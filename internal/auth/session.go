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
	DefaultMaxSessions          = 10_000
	DefaultMaxSessionsPerPlayer = 16
	DefaultSessionTTL           = 24 * time.Hour
)

var (
	ErrSessionNotFound       = errors.New("auth: session not found")
	ErrSessionExpired        = errors.New("auth: session expired")
	ErrSessionRevoked        = errors.New("auth: session revoked")
	ErrUnauthorizedToken     = errors.New("auth: invalid session token")
	ErrSessionOwnerInvalid   = errors.New("auth: synthetic player_id invalid or system prefix forbidden")
	ErrTooManySessions       = errors.New("auth: max active sessions reached")
	ErrTooManyPlayerSessions = errors.New("auth: max active sessions per player reached")
	ErrSeedOwnership         = errors.New("auth: seed does not belong to session")
)

// SessionPolicy define limites de memória, TTL absoluto e expiração por inatividade.
type SessionPolicy struct {
	MaxSessions  int
	MaxPerPlayer int
	TTL          time.Duration
	IdleTTL      time.Duration
}

// SessionStats resume métricas de ciclo de vida sem expor tokens ou hashes.
type SessionStats struct {
	ActiveSessions int    `json:"active_sessions"`
	MaxSessions    int    `json:"max_sessions"`
	MaxPerPlayer   int    `json:"max_per_player"`
	UniquePlayers  int    `json:"unique_players"`
	RevokedTotal   uint64 `json:"revoked_total"`
}

// Session representa uma sessão experimental autenticada e vinculada exclusivamente a um playerID e seed ativa.
type Session struct {
	SessionID    string    `json:"session_id"`
	PlayerID     string    `json:"player_id"`
	ActiveSeedID string    `json:"active_seed_id"`
	SeedIDs      []string  `json:"seed_ids"`
	CreatedAt    time.Time `json:"created_at"`
	LastActiveAt time.Time `json:"last_active_at"`
	ExpiresAt    time.Time `json:"expires_at"`
	tokenHash    [32]byte
}

// SessionIssueResult retorna os metadados públicos da sessão e o token único (entregue apenas na criação).
type SessionIssueResult struct {
	Session      Session `json:"session"`
	SessionToken string  `json:"session_token"`
}

// SessionRegistry gerencia sessões sintéticas efêmeras em memória (subordinadas ao PAM como IdP único).
type SessionRegistry struct {
	mu           sync.RWMutex
	sessions     map[string]*Session
	revoked      map[string]time.Time
	maxSessions  int
	maxPerPlayer int
	ttl          time.Duration
	idleTTL      time.Duration
	revokedTotal uint64
	nowFn        func() time.Time
}

// NewSessionRegistry cria um registro de sessões seguro compatível com o contrato padrão.
func NewSessionRegistry(maxSessions int, ttl time.Duration) *SessionRegistry {
	return NewSessionRegistryWithPolicy(SessionPolicy{
		MaxSessions: maxSessions,
		TTL:         ttl,
	})
}

// NewSessionRegistryWithPolicy cria o registro de sessões aplicando limites por jogador e idle TTL opcional.
func NewSessionRegistryWithPolicy(policy SessionPolicy) *SessionRegistry {
	if policy.MaxSessions <= 0 {
		policy.MaxSessions = DefaultMaxSessions
	}
	if policy.TTL <= 0 {
		policy.TTL = DefaultSessionTTL
	}
	if policy.MaxPerPlayer < 0 {
		policy.MaxPerPlayer = 0
	}
	if policy.IdleTTL < 0 {
		policy.IdleTTL = 0
	}
	return &SessionRegistry{
		sessions:     make(map[string]*Session),
		revoked:      make(map[string]time.Time),
		maxSessions:  policy.MaxSessions,
		maxPerPlayer: policy.MaxPerPlayer,
		ttl:          policy.TTL,
		idleTTL:      policy.IdleTTL,
		nowFn:        func() time.Time { return time.Now().UTC() },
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
	if _, wasRevoked := r.revoked[sessionID]; wasRevoked {
		return SessionIssueResult{}, ErrSessionRevoked
	}
	if len(r.sessions) >= r.maxSessions {
		return SessionIssueResult{}, ErrTooManySessions
	}
	if r.maxPerPlayer > 0 {
		playerCount := 0
		for _, existing := range r.sessions {
			if existing.PlayerID == playerID {
				playerCount++
			}
		}
		if playerCount >= r.maxPerPlayer {
			return SessionIssueResult{}, ErrTooManyPlayerSessions
		}
	}

	sess := &Session{
		SessionID:    sessionID,
		PlayerID:     playerID,
		ActiveSeedID: seedID,
		SeedIDs:      []string{seedID},
		CreatedAt:    now,
		LastActiveAt: now,
		ExpiresAt:    now.Add(r.ttl),
		tokenHash:    tokHash,
	}
	r.sessions[sessionID] = sess

	return SessionIssueResult{
		Session:      cloneSession(sess),
		SessionToken: token,
	}, nil
}

func (r *SessionRegistry) isExpiredLocked(s *Session, now time.Time) bool {
	if !now.Before(s.ExpiresAt) {
		return true
	}
	if r.idleTTL > 0 && !now.Before(s.LastActiveAt.Add(r.idleTTL)) {
		return true
	}
	return false
}

// Authenticate valida sessionID + token em tempo constante e verifica expiração/revogação.
func (r *SessionRegistry) Authenticate(sessionID, token string) (Session, error) {
	if sessionID == "" || token == "" {
		return Session{}, ErrUnauthorizedToken
	}
	providedHash := sha256.Sum256([]byte(token))
	now := r.nowFn()

	r.mu.Lock()
	defer r.mu.Unlock()
	if expAt, rev := r.revoked[sessionID]; rev {
		if now.Before(expAt) {
			return Session{}, ErrSessionRevoked
		}
		delete(r.revoked, sessionID)
	}
	sess, ok := r.sessions[sessionID]
	if !ok {
		return Session{}, ErrSessionNotFound
	}
	if r.isExpiredLocked(sess, now) {
		return Session{}, ErrSessionExpired
	}
	if subtle.ConstantTimeCompare(providedHash[:], sess.tokenHash[:]) != 1 {
		return Session{}, ErrUnauthorizedToken
	}
	sess.LastActiveAt = now
	return cloneSession(sess), nil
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
	if _, rev := r.revoked[sessionID]; rev {
		return Session{}, ErrSessionRevoked
	}
	sess, ok := r.sessions[sessionID]
	if !ok {
		return Session{}, ErrSessionNotFound
	}
	if r.isExpiredLocked(sess, now) {
		return Session{}, ErrSessionExpired
	}
	if subtle.ConstantTimeCompare(providedHash[:], sess.tokenHash[:]) != 1 {
		return Session{}, ErrUnauthorizedToken
	}
	if sess.ActiveSeedID != oldSeedID {
		return Session{}, ErrSeedOwnership
	}
	sess.LastActiveAt = now
	sess.ActiveSeedID = newSeedID
	sess.SeedIDs = append(sess.SeedIDs, newSeedID)
	return cloneSession(sess), nil
}

// RevokeSession permite auto-revogação pelo portador do token de sessão.
func (r *SessionRegistry) RevokeSession(sessionID, token string) error {
	if sessionID == "" || token == "" {
		return ErrUnauthorizedToken
	}
	providedHash := sha256.Sum256([]byte(token))
	now := r.nowFn()

	r.mu.Lock()
	defer r.mu.Unlock()
	sess, ok := r.sessions[sessionID]
	if !ok {
		if _, rev := r.revoked[sessionID]; rev {
			return ErrSessionRevoked
		}
		return ErrSessionNotFound
	}
	if subtle.ConstantTimeCompare(providedHash[:], sess.tokenHash[:]) != 1 {
		return ErrUnauthorizedToken
	}
	r.revokeLocked(sessionID, sess, now)
	return nil
}

// RevokeByAdmin revoga imediatamente uma sessão sem exigir o token do jogador (comando PAM/administrativo).
func (r *SessionRegistry) RevokeByAdmin(sessionID string) error {
	now := r.nowFn()
	r.mu.Lock()
	defer r.mu.Unlock()
	sess, ok := r.sessions[sessionID]
	if !ok {
		if _, rev := r.revoked[sessionID]; rev {
			return ErrSessionRevoked
		}
		return ErrSessionNotFound
	}
	r.revokeLocked(sessionID, sess, now)
	return nil
}

// RevokePlayerSessions revoga todas as sessões ativas pertencentes a um playerID (ex.: logout global PAM).
func (r *SessionRegistry) RevokePlayerSessions(playerID string) int {
	now := r.nowFn()
	r.mu.Lock()
	defer r.mu.Unlock()
	count := 0
	for id, sess := range r.sessions {
		if sess.PlayerID == playerID {
			r.revokeLocked(id, sess, now)
			count++
		}
	}
	return count
}

func (r *SessionRegistry) revokeLocked(sessionID string, sess *Session, now time.Time) {
	clear(sess.tokenHash[:])
	exp := sess.ExpiresAt
	if exp.Before(now) {
		exp = now.Add(time.Minute)
	}
	delete(r.sessions, sessionID)
	r.revoked[sessionID] = exp
	r.revokedTotal++
}

// Get retorna cópia pública da sessão se existente e ativa.
func (r *SessionRegistry) Get(sessionID string) (Session, error) {
	now := r.nowFn()
	r.mu.RLock()
	defer r.mu.RUnlock()
	if _, rev := r.revoked[sessionID]; rev {
		return Session{}, ErrSessionRevoked
	}
	sess, ok := r.sessions[sessionID]
	if !ok {
		return Session{}, ErrSessionNotFound
	}
	if r.isExpiredLocked(sess, now) {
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

// Stats retorna contadores operacionais sem expor tokens nem segredos.
func (r *SessionRegistry) Stats() SessionStats {
	r.mu.RLock()
	defer r.mu.RUnlock()
	players := make(map[string]struct{}, len(r.sessions))
	for _, s := range r.sessions {
		players[s.PlayerID] = struct{}{}
	}
	return SessionStats{
		ActiveSessions: len(r.sessions),
		MaxSessions:    r.maxSessions,
		MaxPerPlayer:   r.maxPerPlayer,
		UniquePlayers:  len(players),
		RevokedTotal:   r.revokedTotal,
	}
}

// PruneExpired remove sessões vencidas e marcações antigas de revogação.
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
		if r.isExpiredLocked(s, now) {
			delete(r.sessions, id)
		}
	}
	for id, exp := range r.revoked {
		if !now.Before(exp) {
			delete(r.revoked, id)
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
