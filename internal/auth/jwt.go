package auth

import (
	"crypto/hmac"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"strings"
	"time"
)

const (
	RolePlayer  = "player"
	RoleService = "service"
	RoleAdmin   = "admin"

	DefaultIssuer   = "core-zero-pam"
	DefaultAudience = "core-zero-financial-core"
	maxClockSkew    = 30 * time.Second
)

var (
	ErrMissingBearerToken = errors.New("auth: missing bearer token")
	ErrInvalidJWT         = errors.New("auth: invalid or expired HS256 token")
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

// JWTClaims define o payload canônico esperado pelo PAM e Financial Core.
type JWTClaims struct {
	Issuer    string   `json:"iss"`
	Subject   string   `json:"sub"`
	Audience  string   `json:"aud"`
	Role      string   `json:"role"`
	Scopes    []string `json:"scopes,omitempty"`
	TokenID   string   `json:"jti,omitempty"`
	IssuedAt  int64    `json:"iat"`
	ExpiresAt int64    `json:"exp"`
}

// JWTVerifier valida tokens JWT HS256 emitidos pelo PAM para integração loopback.
type JWTVerifier struct {
	secret   []byte
	issuer   string
	audience string
	nowFn    func() time.Time
}

// NewJWTVerifier cria um verificador HS256 compatível com o contrato do Financial Core.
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

// Enabled indica se a verificação JWT HS256 está configurada com segredo não vazio.
func (v *JWTVerifier) Enabled() bool {
	return v != nil && len(v.secret) > 0
}

// Verify valida estritamente assinatura HMAC-SHA256, algoritmo HS256, iss, aud, exp, iat, sub e role.
func (v *JWTVerifier) Verify(token string) (JWTPrincipal, error) {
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
	if err := json.Unmarshal(hdrBytes, &hdr); err != nil || hdr.Alg != "HS256" {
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
	if claims.Issuer != v.issuer || claims.Audience != v.audience {
		return JWTPrincipal{}, ErrInvalidJWT
	}
	if claims.ExpiresAt <= 0 || now > claims.ExpiresAt+skew {
		return JWTPrincipal{}, ErrInvalidJWT
	}
	if claims.IssuedAt > now+skew {
		return JWTPrincipal{}, ErrInvalidJWT
	}
	if !isValidJWTSubject(claims.Subject) {
		return JWTPrincipal{}, ErrInvalidJWT
	}
	switch claims.Role {
	case RolePlayer, RoleService, RoleAdmin:
	default:
		return JWTPrincipal{}, ErrInvalidJWT
	}

	return JWTPrincipal{
		Role:    claims.Role,
		Subject: claims.Subject,
		Issuer:  claims.Issuer,
		TokenID: claims.TokenID,
		Scopes:  claims.Scopes,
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
