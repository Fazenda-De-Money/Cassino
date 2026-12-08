package authorization

import (
	"bytes"
	"crypto/hmac"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"slices"
	"strings"
	"sync"
	"time"
)

const (
	AudFinancialCore = "core-zero-financial-core"
	AudGameEngine    = "core-zero-game-engine"
	AudAdminAPI      = "core-zero-admin-api"
	AudPlayerBFF     = "core-zero-player-bff"
	AudPayments      = "core-zero-payments"
)

var (
	ErrUnauthenticated     = errors.New("unauthenticated")
	ErrForbidden           = errors.New("forbidden")
	ErrMassAssignment      = errors.New("unknown or protected field rejected")
	ErrReplayDetected      = errors.New("replayed nonce or jti rejected")
	ErrIdempotencyConflict = errors.New("idempotency payload mismatch")
	ErrProhibitedAdminOp   = errors.New("prohibited administrative operation")
)

// TokenClaims representa o envelope estrito de acesso de usuário ou serviço.
type TokenClaims struct {
	Issuer      string   `json:"iss"`
	Subject     string   `json:"sub"`
	Audience    string   `json:"aud"`
	Role        string   `json:"role"`
	Scopes      []string `json:"scopes"`
	TokenID     string   `json:"jti"`
	MFAVerified bool     `json:"mfa_verified"`
	IssuedAt    int64    `json:"iat"`
	ExpiresAt   int64    `json:"exp"`
}

// Guard valida tokens, revogação, replay, idempotência, ownership e proibições admin.
type Guard struct {
	mu          sync.Mutex
	signingKey  []byte
	revokedJTIs map[string]struct{}
	usedNonces  map[string]time.Time
	idempotency map[string]string
	nowFn       func() time.Time
}

// NewGuard instancia o avaliador autoritativo server-side de segurança de API.
func NewGuard(signingKey []byte, nowFn func() time.Time) *Guard {
	if nowFn == nil {
		nowFn = time.Now
	}
	return &Guard{
		signingKey:  signingKey,
		revokedJTIs: make(map[string]struct{}),
		usedNonces:  make(map[string]time.Time),
		idempotency: make(map[string]string),
		nowFn:       nowFn,
	}
}

// SignToken assina JWT HS256 determinístico para testes de laboratório.
func (g *Guard) SignToken(c TokenClaims) (string, error) {
	hdr, err := json.Marshal(struct {
		Alg string `json:"alg"`
		Typ string `json:"typ"`
	}{Alg: "HS256", Typ: "JWT"})
	if err != nil {
		return "", err
	}
	body, err := json.Marshal(c)
	if err != nil {
		return "", err
	}
	input := base64.RawURLEncoding.EncodeToString(hdr) + "." + base64.RawURLEncoding.EncodeToString(body)
	mac := hmac.New(sha256.New, g.signingKey)
	_, _ = mac.Write([]byte(input))
	return input + "." + base64.RawURLEncoding.EncodeToString(mac.Sum(nil)), nil
}

// RevokeJTI invalida imediatamente um token ativo no servidor.
func (g *Guard) RevokeJTI(jti string) {
	if jti == "" {
		return
	}
	g.mu.Lock()
	g.revokedJTIs[jti] = struct{}{}
	g.mu.Unlock()
}

// VerifyToken valida assinatura, expiração, revogação por JTI, issuer e audiência esperada.
func (g *Guard) VerifyToken(rawToken, expectedIssuer, expectedAudience string) (TokenClaims, error) {
	parts := strings.Split(rawToken, ".")
	if len(parts) != 3 {
		return TokenClaims{}, ErrUnauthenticated
	}
	hdrBytes, err := base64.RawURLEncoding.DecodeString(parts[0])
	if err != nil {
		return TokenClaims{}, ErrUnauthenticated
	}
	var hdr struct {
		Alg string `json:"alg"`
		Typ string `json:"typ"`
	}
	if err := json.Unmarshal(hdrBytes, &hdr); err != nil || hdr.Alg != "HS256" || hdr.Typ != "JWT" {
		return TokenClaims{}, ErrUnauthenticated
	}
	sig, err := base64.RawURLEncoding.DecodeString(parts[2])
	if err != nil || len(sig) != sha256.Size {
		return TokenClaims{}, ErrUnauthenticated
	}
	mac := hmac.New(sha256.New, g.signingKey)
	_, _ = mac.Write([]byte(parts[0] + "." + parts[1]))
	if subtle.ConstantTimeCompare(sig, mac.Sum(nil)) != 1 {
		return TokenClaims{}, ErrUnauthenticated
	}
	payloadBytes, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil {
		return TokenClaims{}, ErrUnauthenticated
	}
	var c TokenClaims
	if err := json.Unmarshal(payloadBytes, &c); err != nil {
		return TokenClaims{}, ErrUnauthenticated
	}
	now := g.nowFn().UTC().Unix()
	if c.Issuer != expectedIssuer || c.Audience != expectedAudience || c.ExpiresAt <= now || c.Subject == "" || c.TokenID == "" {
		return TokenClaims{}, ErrUnauthenticated
	}
	g.mu.Lock()
	_, revoked := g.revokedJTIs[c.TokenID]
	g.mu.Unlock()
	if revoked {
		return TokenClaims{}, ErrUnauthenticated
	}
	return c, nil
}

// AuthorizeObjectAccess garante BOLA/IDOR (player só acessa próprio ownerID) e escopo mínimo.
func AuthorizeObjectAccess(c TokenClaims, ownerID, requiredScope string) error {
	if !slices.Contains(c.Scopes, requiredScope) {
		return fmt.Errorf("%w: missing scope %s", ErrForbidden, requiredScope)
	}
	if c.Role == "PLAYER" {
		if c.Subject != ownerID {
			return fmt.Errorf("%w: player %s cannot access owner %s", ErrForbidden, c.Subject, ownerID)
		}
		return nil
	}
	if c.Audience != AudAdminAPI && c.Audience != AudFinancialCore {
		return fmt.Errorf("%w: invalid audience %s", ErrForbidden, c.Audience)
	}
	if c.Audience == AudAdminAPI && !c.MFAVerified {
		return fmt.Errorf("%w: admin MFA required", ErrForbidden)
	}
	return nil
}

// AuthorizeAdminFunction bloqueia escalada vertical/BFLA e operações proibidas no Backoffice.
func AuthorizeAdminFunction(c TokenClaims, action, requiredRole, requiredScope string) error {
	switch action {
	case "override_rng_outcome", "set_player_rtp", "direct_balance_edit", "arbitrary_password_reset":
		return fmt.Errorf("%w: %s", ErrProhibitedAdminOp, action)
	}
	if c.Role == "PLAYER" || c.Role == "ANONYMOUS" {
		return fmt.Errorf("%w: non-admin role %s", ErrForbidden, c.Role)
	}
	if c.Audience != AudAdminAPI || !c.MFAVerified {
		return fmt.Errorf("%w: admin context and MFA required", ErrForbidden)
	}
	if requiredRole != "" && c.Role != requiredRole && c.Role != "ACCESS_ADMIN" {
		return fmt.Errorf("%w: role %s missing %s", ErrForbidden, c.Role, requiredRole)
	}
	if !slices.Contains(c.Scopes, requiredScope) {
		return fmt.Errorf("%w: missing scope %s", ErrForbidden, requiredScope)
	}
	return nil
}

// DecodeStrictProfileUpdate bloqueia mass assignment, owner_id e role enviados pelo cliente.
type SafeProfileUpdate struct {
	DisplayName string `json:"display_name"`
}

func DecodeStrictProfileUpdate(raw []byte) (SafeProfileUpdate, error) {
	var out SafeProfileUpdate
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.DisallowUnknownFields()
	if err := dec.Decode(&out); err != nil {
		return SafeProfileUpdate{}, fmt.Errorf("%w: %v", ErrMassAssignment, err)
	}
	if strings.TrimSpace(out.DisplayName) == "" {
		return SafeProfileUpdate{}, errors.New("display_name required")
	}
	return out, nil
}

// CheckReplayNonce impede reutilização do mesmo nonce/jti em janela de proteção.
func (g *Guard) CheckReplayNonce(nonce string) error {
	if strings.TrimSpace(nonce) == "" {
		return ErrReplayDetected
	}
	g.mu.Lock()
	defer g.mu.Unlock()
	if _, seen := g.usedNonces[nonce]; seen {
		return ErrReplayDetected
	}
	g.usedNonces[nonce] = g.nowFn().UTC()
	return nil
}

// CheckIdempotency rejeita payload divergente para uma mesma Idempotency-Key.
func (g *Guard) CheckIdempotency(op, key string, body []byte) error {
	sum := sha256.Sum256(body)
	digest := hex.EncodeToString(sum[:])
	composite := op + ":" + key
	g.mu.Lock()
	defer g.mu.Unlock()
	if prev, ok := g.idempotency[composite]; ok {
		if prev != digest {
			return ErrIdempotencyConflict
		}
		return nil
	}
	g.idempotency[composite] = digest
	return nil
}

// RedactSensitive remove cabeçalhos e chaves sensíveis antes de gravar logs ou auditoria.
func RedactSensitive(fields map[string]string) map[string]string {
	out := make(map[string]string, len(fields))
	for k, v := range fields {
		lower := strings.ToLower(k)
		if strings.Contains(lower, "token") || strings.Contains(lower, "secret") ||
			strings.Contains(lower, "password") || strings.Contains(lower, "cookie") ||
			strings.Contains(lower, "authorization") || strings.Contains(lower, "api-key") ||
			strings.Contains(lower, "mfa") {
			out[k] = "[REDACTED]"
			continue
		}
		out[k] = v
	}
	return out
}
