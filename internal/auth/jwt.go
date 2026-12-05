package auth

import (
	"context"
	"crypto/hmac"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"sync"
	"time"
)

const (
	RolePlayer  = "player"
	RoleService = "service"
	RoleAdmin   = "admin"

	DefaultIssuer   = "core-zero-pam"
	DefaultAudience = "core-zero-game-engine"

	ForbiddenFinancialCoreAudience = "core-zero-financial-core"
	ForbiddenBackofficeAudience    = "core-zero-admin-api"
	ForbiddenPlayerBFFAudience     = "core-zero-player-bff"

	ScopeSessionWrite    = "game:session:write"
	ScopeRoundPlay       = "game:round:play"
	ScopeRoundRead       = "game:round:read"
	ScopeServiceInternal = "game:service:internal"
	ScopeAdminRecovery   = "game:admin:recovery"

	MinSigningSecretBytes = 32
	maxClockSkew          = 30 * time.Second
)

var (
	ErrMissingBearerToken  = errors.New("auth: missing bearer token")
	ErrInvalidJWT          = errors.New("auth: invalid or expired HS256 token")
	ErrTokenNotYetValid    = errors.New("auth: token not yet valid (nbf)")
	ErrMissingJTI          = errors.New("auth: missing required token jti")
	ErrTokenRevoked        = errors.New("auth: token revoked")
	ErrRevocationUnavailable = errors.New("auth: revocation store unavailable")
	ErrWeakSigningSecret   = errors.New("auth: signing secret must have at least 32 bytes")
	ErrInvalidAudience     = errors.New("auth: invalid or cross-service JWT audience")
	ErrForbiddenOwner      = errors.New("auth: JWT subject does not own target resource")
	ErrInsufficientScope   = errors.New("auth: JWT missing required scope")
)

// JWTPrincipal representa a identidade autenticada extraída de um JWT HS256 validado.
type JWTPrincipal struct {
	Role    string   `json:"role"`
	Subject string   `json:"sub"`
	Issuer  string   `json:"iss"`
	TokenID string   `json:"jti,omitempty"`
	Scopes  []string `json:"scopes,omitempty"`
}

// CanAccessOwner valida ownership estrito (sub == ownerID para role=player).
func (p JWTPrincipal) CanAccessOwner(ownerID string) bool {
	if p.Role == RoleAdmin || p.Role == RoleService {
		return true
	}
	return p.Role == RolePlayer && p.Subject != "" && p.Subject == ownerID
}

// HasScope verifica correspondência exata de scope, rejeitando strings vazias e wildcard "*".
func (p JWTPrincipal) HasScope(required string) bool {
	if required == "" || required == "*" {
		return false
	}
	for _, s := range p.Scopes {
		if s == "*" || s == "" {
			continue
		}
		if s == required {
			return true
		}
	}
	return false
}

// AuthorizePlayerAction exige ownership para player ou credencial de serviço interna + scope exato.
func (p JWTPrincipal) AuthorizePlayerAction(ownerID, requiredScope string) error {
	switch p.Role {
	case RolePlayer:
		if p.Subject == "" || ownerID == "" || p.Subject != ownerID {
			return ErrForbiddenOwner
		}
		if !p.HasScope(requiredScope) {
			return fmt.Errorf("%w: %s", ErrInsufficientScope, requiredScope)
		}
		return nil
	case RoleService:
		if !p.HasScope(ScopeServiceInternal) || !p.HasScope(requiredScope) {
			return fmt.Errorf("%w: %s + %s", ErrInsufficientScope, ScopeServiceInternal, requiredScope)
		}
		return nil
	default:
		return fmt.Errorf("%w: role %q cannot invoke player action without dedicated internal/admin path", ErrInsufficientScope, p.Role)
	}
}

// AuthorizeServiceRead valida chamadas internas serviço-a-serviço separadas de tokens de jogador.
func (p JWTPrincipal) AuthorizeServiceRead(requiredScope string) error {
	if p.Role != RoleService {
		return fmt.Errorf("%w: internal service role required", ErrInsufficientScope)
	}
	if !p.HasScope(ScopeServiceInternal) || !p.HasScope(requiredScope) {
		return fmt.Errorf("%w: %s + %s", ErrInsufficientScope, ScopeServiceInternal, requiredScope)
	}
	return nil
}

// ValidateGameEngineAudience aceita exclusivamente a audience dedicada do Game Engine.
func ValidateGameEngineAudience(audience string) error {
	aud := strings.TrimSpace(audience)
	if aud == "" || aud != audience {
		return fmt.Errorf("%w: empty or untrimmed audience", ErrInvalidAudience)
	}
	if aud != DefaultAudience {
		return fmt.Errorf("%w: got %q, want %q", ErrInvalidAudience, aud, DefaultAudience)
	}
	return nil
}

// RevocationChecker consulta o estado de revogação por jti de forma fail-closed.
type RevocationChecker interface {
	IsRevoked(ctx context.Context, jti string) (bool, error)
}

// InMemoryRevocationChecker armazena JTIs revogados localmente com segurança concorrente.
type InMemoryRevocationChecker struct {
	mu      sync.RWMutex
	revoked map[string]struct{}
}

// NewInMemoryRevocationChecker cria um registro local de revogação pré-populado.
func NewInMemoryRevocationChecker(jtis ...string) *InMemoryRevocationChecker {
	m := make(map[string]struct{}, len(jtis))
	for _, jti := range jtis {
		if t := strings.TrimSpace(jti); t != "" {
			m[t] = struct{}{}
		}
	}
	return &InMemoryRevocationChecker{revoked: m}
}

// Revoke registra um jti como revogado.
func (c *InMemoryRevocationChecker) Revoke(jti string) {
	if c == nil {
		return
	}
	if t := strings.TrimSpace(jti); t != "" {
		c.mu.Lock()
		c.revoked[t] = struct{}{}
		c.mu.Unlock()
	}
}

// IsRevoked retorna true se o jti foi explicitamente revogado.
func (c *InMemoryRevocationChecker) IsRevoked(_ context.Context, jti string) (bool, error) {
	if c == nil {
		return false, ErrRevocationUnavailable
	}
	c.mu.RLock()
	_, ok := c.revoked[strings.TrimSpace(jti)]
	c.mu.RUnlock()
	return ok, nil
}

// JWTClaims define o payload canônico esperado pelo PAM e Financial Core.
type JWTClaims struct {
	Issuer    string   `json:"iss"`
	Subject   string   `json:"sub"`
	Audience  string   `json:"aud"`
	Role      string   `json:"role"`
	Scopes    []string `json:"scopes,omitempty"`
	TokenID   string   `json:"jti,omitempty"`
	IssuedAt  int64    `json:"iat"`
	NotBefore int64    `json:"nbf,omitempty"`
	ExpiresAt int64    `json:"exp"`
}

// JWTVerifier valida tokens JWT HS256 emitidos pelo PAM para integração loopback.
type JWTVerifier struct {
	secret     []byte
	issuer     string
	audience   string
	requireJTI bool
	revocation RevocationChecker
	nowFn      func() time.Time
}

// NewJWTVerifier cria um verificador HS256 isolado para a audience configurada.
func NewJWTVerifier(secret, issuer, audience string) *JWTVerifier {
	if issuer == "" {
		issuer = DefaultIssuer
	}
	if audience == "" {
		audience = DefaultAudience
	}
	return &JWTVerifier{
		secret:   []byte(secret),
		issuer:   issuer,
		audience: audience,
		nowFn:    func() time.Time { return time.Now().UTC() },
	}
}

// NewStrictGameEngineJWTVerifier valida tamanho mínimo do segredo e audience exclusiva do Game Engine.
func NewStrictGameEngineJWTVerifier(secret, issuer, audience string) (*JWTVerifier, error) {
	if len(secret) < MinSigningSecretBytes {
		return nil, ErrWeakSigningSecret
	}
	if issuer == "" {
		issuer = DefaultIssuer
	}
	if audience == "" {
		audience = DefaultAudience
	}
	if err := ValidateGameEngineAudience(audience); err != nil {
		return nil, err
	}
	return NewJWTVerifier(secret, issuer, audience), nil
}

// Audience retorna a audience esperada pelo verificador.
func (v *JWTVerifier) Audience() string {
	if v == nil {
		return ""
	}
	return v.audience
}

// SetRequireJTI ativa ou desativa a obrigatoriedade estrita do claim jti.
func (v *JWTVerifier) SetRequireJTI(required bool) *JWTVerifier {
	if v != nil {
		v.requireJTI = required
	}
	return v
}

// SetRevocationChecker conecta um consultor de revogação fail-closed ao verificador.
func (v *JWTVerifier) SetRevocationChecker(checker RevocationChecker) *JWTVerifier {
	if v != nil {
		v.revocation = checker
	}
	return v
}

// Enabled indica se a verificação JWT HS256 está configurada com segredo não vazio e audience válida.
func (v *JWTVerifier) Enabled() bool {
	return v != nil && len(v.secret) > 0 && ValidateGameEngineAudience(v.audience) == nil
}

// Verify valida estritamente assinatura HMAC-SHA256, algoritmo HS256, iss, aud única, exp, nbf, iat, jti, sub e role.
func (v *JWTVerifier) Verify(token string) (JWTPrincipal, error) {
	return v.VerifyContext(context.Background(), token)
}

// VerifyContext valida o JWT aplicando nbf, obrigatoriedade de jti e revogação fail-closed com contexto.
func (v *JWTVerifier) VerifyContext(ctx context.Context, token string) (JWTPrincipal, error) {
	if !v.Enabled() {
		return JWTPrincipal{}, ErrInvalidJWT
	}
	parts := strings.Split(token, ".")
	if len(parts) != 3 || parts[0] == "" || parts[1] == "" || parts[2] == "" {
		return JWTPrincipal{}, ErrInvalidJWT
	}

	hdrBytes, err := base64.RawURLEncoding.DecodeString(parts[0])
	if err != nil {
		return JWTPrincipal{}, ErrInvalidJWT
	}
	var hdr struct {
		Alg string `json:"alg"`
		Typ string `json:"typ"`
	}
	if err := json.Unmarshal(hdrBytes, &hdr); err != nil || hdr.Alg != "HS256" || (hdr.Typ != "" && hdr.Typ != "JWT") {
		return JWTPrincipal{}, ErrInvalidJWT
	}

	sigBytes, err := base64.RawURLEncoding.DecodeString(parts[2])
	if err != nil || len(sigBytes) != sha256.Size {
		return JWTPrincipal{}, ErrInvalidJWT
	}

	signingInput := parts[0] + "." + parts[1]
	mac := hmac.New(sha256.New, v.secret)
	_, _ = mac.Write([]byte(signingInput))
	expectedSig := mac.Sum(nil)
	if subtle.ConstantTimeCompare(sigBytes, expectedSig) != 1 {
		return JWTPrincipal{}, ErrInvalidJWT
	}

	payloadBytes, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil {
		return JWTPrincipal{}, ErrInvalidJWT
	}
	var claims JWTClaims
	if err := json.Unmarshal(payloadBytes, &claims); err != nil {
		return JWTPrincipal{}, ErrInvalidJWT
	}

	now := v.nowFn().UTC().Unix()
	skew := int64(maxClockSkew.Seconds())
	if claims.Issuer != v.issuer || ValidateGameEngineAudience(claims.Audience) != nil || claims.Audience != v.audience {
		return JWTPrincipal{}, ErrInvalidJWT
	}
	if claims.IssuedAt <= 0 || claims.ExpiresAt <= claims.IssuedAt || now > claims.ExpiresAt+skew {
		return JWTPrincipal{}, ErrInvalidJWT
	}
	if claims.IssuedAt > now+skew {
		return JWTPrincipal{}, ErrInvalidJWT
	}
	if claims.NotBefore > 0 && now+skew < claims.NotBefore {
		return JWTPrincipal{}, ErrTokenNotYetValid
	}
	if (v.requireJTI || v.revocation != nil) && strings.TrimSpace(claims.TokenID) == "" {
		return JWTPrincipal{}, ErrMissingJTI
	}
	if v.revocation != nil {
		revoked, err := v.revocation.IsRevoked(ctx, claims.TokenID)
		if err != nil {
			return JWTPrincipal{}, ErrRevocationUnavailable
		}
		if revoked {
			return JWTPrincipal{}, ErrTokenRevoked
		}
	}
	if !isValidJWTSubject(claims.Subject) {
		return JWTPrincipal{}, ErrInvalidJWT
	}
	switch claims.Role {
	case RolePlayer, RoleService, RoleAdmin:
	default:
		return JWTPrincipal{}, ErrInvalidJWT
	}

	var scopesCopy []string
	if len(claims.Scopes) > 0 {
		scopesCopy = append([]string(nil), claims.Scopes...)
	}

	return JWTPrincipal{
		Role:    claims.Role,
		Subject: claims.Subject,
		Issuer:  claims.Issuer,
		TokenID: claims.TokenID,
		Scopes:  scopesCopy,
	}, nil
}

// SignHS256 assina um JWT HS256 determinístico para testes integrados locais.
func SignHS256(secret string, claims JWTClaims) (string, error) {
	if secret == "" {
		return "", errors.New("auth: empty signing secret")
	}
	if claims.Issuer == "" {
		claims.Issuer = DefaultIssuer
	}
	if claims.Audience == "" {
		claims.Audience = DefaultAudience
	}
	hdrJSON := []byte(`{"alg":"HS256","typ":"JWT"}`)
	payloadJSON, err := json.Marshal(claims)
	if err != nil {
		return "", fmt.Errorf("auth: marshal claims: %w", err)
	}
	signingInput := base64.RawURLEncoding.EncodeToString(hdrJSON) + "." + base64.RawURLEncoding.EncodeToString(payloadJSON)
	mac := hmac.New(sha256.New, []byte(secret))
	_, _ = mac.Write([]byte(signingInput))
	sig := base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
	return signingInput + "." + sig, nil
}

func isValidJWTSubject(sub string) bool {
	if len(sub) == 0 || len(sub) > 64 {
		return false
	}
	for i := 0; i < len(sub); i++ {
		c := sub[i]
		if !((c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') || c == '.' || c == '_' || c == ':' || c == '-') {
			return false
		}
	}
	return true
}
