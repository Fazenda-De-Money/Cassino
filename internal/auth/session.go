package auth

import (
	"context"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"errors"
	"strings"
	"sync"
	"time"

	"core-zero/internal/rng"
)

const (
	DefaultMaxSessions = 10_000
	DefaultSessionTTL  = 24 * time.Hour
)

var (
	ErrSessionNotFound     = errors.New("auth: session not found")
	ErrSessionExpired      = errors.New("auth: session expired")
	ErrUnauthorizedToken   = errors.New("auth: invalid session token")
	ErrSessionOwnerInvalid = errors.New("auth: synthetic player_id invalid or system prefix forbidden")
	ErrTooManySessions     = errors.New("auth: max active sessions reached")
	ErrSeedOwnership       = errors.New("auth: seed does not belong to session")
)

// Session representa uma sessão experimental autenticada e vinculada exclusivamente a um playerID e seed ativa.
type Session struct {
	SessionID    string    `json:"session_id"`
	PlayerID     string    `json:"player_id"`
	ActiveSeedID string    `json:"active_seed_id"`
	SeedIDs      []string  `json:"seed_ids"`
	CreatedAt    time.Time `json:"created_at"`
	ExpiresAt    time.Time `json:"expires_at"`
	tokenHash    [32]byte
}

// SessionIssueResult retorna os metadados públicos da sessão e o token único (entregue apenas na criação).
type SessionIssueResult struct {
	Session      Session `json:"session"`
	SessionToken string  `json:"session_token"`
}

// SessionRegistry gerencia sessões sintéticas com TTL, limite anti-DoS de memória e validação constante.
type SessionRegistry struct {
	mu          sync.RWMutex
	sessions    map[string]*Session
	maxSessions int
	ttl         time.Duration
	nowFn       func() time.Time
}

// NewSessionRegistry cria um registro de sessões seguro.
func NewSessionRegistry(maxSessions int, ttl time.Duration) *SessionRegistry {
	if maxSessions <= 0 {
		maxSessions = DefaultMaxSessions
	}
	if ttl <= 0 {
		ttl = DefaultSessionTTL
	}
	return &SessionRegistry{
		sessions:    make(map[string]*Session),
		maxSessions: maxSessions,
		ttl:         ttl,
		nowFn:       func() time.Time { return time.Now().UTC() },
	}
}

func validateSyntheticPlayerID(playerID string) error {
	if playerID == "" || len(playerID) > 128 || strings.TrimSpace(playerID) != playerID || strings.HasPrefix(playerID, "system:") {
		return ErrSessionOwnerInvalid
	}
	for _, r := range playerID {
		if r == '|' || r < 32 {
			return ErrSessionOwnerInvalid
		}
	}
	return nil
}

// CreateSession cria uma sessão experimental vinculada a playerID e seedID, emitindo token criptográfico de 256 bits.
func (r *SessionRegistry) CreateSession(playerID, seedID string) (SessionIssueResult, error) {
	idBytes, err := rng.CryptoBytes(16)
	if err != nil {
		return SessionIssueResult{}, err
	}
	return r.CreateSessionWithID("sess_"+hex.EncodeToString(idBytes), playerID, seedID)
}

// CreateSessionWithID registra uma sessão vinculada a um sessionID pré-alocado (para amarrar seedID <-> sessionID).
func (r *SessionRegistry) CreateSessionWithID(sessionID, playerID, seedID string) (SessionIssueResult, error) {
	if sessionID == "" || len(sessionID) > 128 || strings.TrimSpace(sessionID) != sessionID || strings.ContainsRune(sessionID, '|') {
		return SessionIssueResult{}, ErrSessionOwnerInvalid
	}
	if err := validateSyntheticPlayerID(playerID); err != nil {
		return SessionIssueResult{}, err
	}
	if strings.TrimSpace(seedID) == "" {
		return SessionIssueResult{}, errors.New("auth: seedID is required")
	}

	tokBytes, err := rng.CryptoBytes(32)
	if err != nil {
		return SessionIssueResult{}, err
	}
	token := hex.EncodeToString(tokBytes)
	tokHash := sha256.Sum256([]byte(token))

	now := r.nowFn()
	r.mu.Lock()
	defer r.mu.Unlock()
	r.pruneExpiredLocked(now)
	if _, exists := r.sessions[sessionID]; exists {
		return SessionIssueResult{}, errors.New("auth: duplicate session_id")
	}
	if len(r.sessions) >= r.maxSessions {
		return SessionIssueResult{}, ErrTooManySessions
	}

	sess := &Session{
		SessionID:    sessionID,
		PlayerID:     playerID,
		ActiveSeedID: seedID,
		SeedIDs:      []string{seedID},
		CreatedAt:    now,
		ExpiresAt:    now.Add(r.ttl),
		tokenHash:    tokHash,
	}
	r.sessions[sessionID] = sess

	return SessionIssueResult{
		Session:      cloneSession(sess),
		SessionToken: token,
	}, nil
}

// Authenticate valida sessionID + token em tempo constante e verifica expiração.
func (r *SessionRegistry) Authenticate(sessionID, token string) (Session, error) {
	if sessionID == "" || token == "" {
		return Session{}, ErrUnauthorizedToken
	}
	providedHash := sha256.Sum256([]byte(token))
	now := r.nowFn()

	r.mu.RLock()
	sess, ok := r.sessions[sessionID]
	if !ok {
		r.mu.RUnlock()
		return Session{}, ErrSessionNotFound
	}
	if !now.Before(sess.ExpiresAt) {
		r.mu.RUnlock()
		return Session{}, ErrSessionExpired
	}
	if subtle.ConstantTimeCompare(providedHash[:], sess.tokenHash[:]) != 1 {
		r.mu.RUnlock()
		return Session{}, ErrUnauthorizedToken
	}
	cp := cloneSession(sess)
	r.mu.RUnlock()
	return cp, nil
}

// BindRotatedSeed atualiza a semente ativa da sessão preservando histórico para verificação pós-rotação.
func (r *SessionRegistry) BindRotatedSeed(sessionID, token, oldSeedID, newSeedID string) (Session, error) {
	if newSeedID == "" {
		return Session{}, errors.New("auth: newSeedID is required")
	}
	providedHash := sha256.Sum256([]byte(token))
	now := r.nowFn()

	r.mu.Lock()
	defer r.mu.Unlock()
	sess, ok := r.sessions[sessionID]
	if !ok {
		return Session{}, ErrSessionNotFound
	}
	if !now.Before(sess.ExpiresAt) {
		return Session{}, ErrSessionExpired
	}
	if subtle.ConstantTimeCompare(providedHash[:], sess.tokenHash[:]) != 1 {
		return Session{}, ErrUnauthorizedToken
	}
	if sess.ActiveSeedID != oldSeedID {
		return Session{}, ErrSeedOwnership
	}
	sess.ActiveSeedID = newSeedID
	sess.SeedIDs = append(sess.SeedIDs, newSeedID)
	return cloneSession(sess), nil
}

// Get retorna cópia pública da sessão se existente e ativa.
func (r *SessionRegistry) Get(sessionID string) (Session, error) {
	now := r.nowFn()
	r.mu.RLock()
	defer r.mu.RUnlock()
	sess, ok := r.sessions[sessionID]
	if !ok {
		return Session{}, ErrSessionNotFound
	}
	if !now.Before(sess.ExpiresAt) {
		return Session{}, ErrSessionExpired
	}
	return cloneSession(sess), nil
}

// Count retorna o total de sessões ativas em memória.
func (r *SessionRegistry) Count() int {
	r.mu.RLock()
	defer r.mu.RUnlock()
	return len(r.sessions)
}

// PruneExpired remove sessões vencidas e retorna quantas foram liberadas.
func (r *SessionRegistry) PruneExpired() int {
	now := r.nowFn()
	r.mu.Lock()
	before := len(r.sessions)
	r.pruneExpiredLocked(now)
	removed := before - len(r.sessions)
	r.mu.Unlock()
	return removed
}

// StartPruner executa limpeza periódica em background até o cancelamento do context.
func (r *SessionRegistry) StartPruner(ctx context.Context, interval time.Duration) <-chan struct{} {
	if interval <= 0 {
		interval = time.Minute
	}
	done := make(chan struct{})
	go func() {
		defer close(done)
		t := time.NewTicker(interval)
		defer t.Stop()
		for {
			select {
			case <-ctx.Done():
				return
			case <-t.C:
				r.PruneExpired()
			}
		}
	}()
	return done
}

func (r *SessionRegistry) pruneExpiredLocked(now time.Time) {
	for id, s := range r.sessions {
		if !now.Before(s.ExpiresAt) {
			delete(r.sessions, id)
		}
	}
}

func cloneSession(s *Session) Session {
	cp := *s
	cp.tokenHash = [32]byte{}
	if s.SeedIDs != nil {
		cp.SeedIDs = append([]string(nil), s.SeedIDs...)
	}
	return cp
}
