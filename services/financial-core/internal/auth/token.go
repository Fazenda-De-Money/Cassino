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
	RolePlayer        = "player"
	RoleService       = "service"
	RolePayoutService = "payout_service"
	RoleAuditor       = "auditor"
	RoleReconciler    = "reconciler"
	RoleAdmin         = "admin"

	DefaultIssuer   = "core-zero-pam"
	DefaultAudience = "core-zero-financial-core"
	maxClockSkew    = 30 * time.Second
)

var (
	ErrMissingToken     = errors.New("missing bearer token")
	ErrInvalidToken     = errors.New("invalid or expired token")
	ErrTokenNotYetValid = errors.New("token not yet valid (nbf)")
	ErrMissingJTI       = errors.New("missing jti claim")
)

type Principal struct {
	Role    string   `json:"role"`
	Subject string   `json:"sub"`
	Issuer  string   `json:"iss"`
	TokenID string   `json:"jti,omitempty"`
	Scopes  []string `json:"scopes,omitempty"`
}

func (p Principal) CanAccessOwner(ownerID string) bool {
	if p.Role == RoleAdmin || p.Role == RoleService {
		return true
	}
	return p.Role == RolePlayer && p.Subject != "" && p.Subject == ownerID
}

type Claims struct {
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

type Verifier struct {
	secret     []byte
	keys       map[string][]byte
	issuer     string
	audience   string
	requireJTI bool
	nowFn      func() time.Time
}

func NewVerifier(secret, issuer, audience string) *Verifier {
	return NewVerifierWithKeys(nil, secret, issuer, audience)
}

func NewVerifierWithKeys(keys map[string]string, defaultSecret, issuer, audience string) *Verifier {
	if issuer == "" {
		issuer = DefaultIssuer
	}
	if audience == "" {
		audience = DefaultAudience
	}
	keyBytes := make(map[string][]byte, len(keys))
	for k, s := range keys {
		if k != "" && s != "" {
			keyBytes[k] = []byte(s)
		}
	}
	return &Verifier{
		secret:   []byte(defaultSecret),
		keys:     keyBytes,
		issuer:   issuer,
		audience: audience,
		nowFn:    time.Now,
	}
}

// ParseKeySet decodifica pares "kid1=segredo1,kid2=segredo2" para rotação sem downtime.
func ParseKeySet(raw string) (map[string]string, error) {
	raw = strings.TrimSpace(raw)
	if raw == "" {
		return nil, nil
	}
	out := make(map[string]string)
	for _, entry := range strings.Split(raw, ",") {
		entry = strings.TrimSpace(entry)
		if entry == "" {
			continue
		}
		kid, sec, ok := strings.Cut(entry, "=")
		kid = strings.TrimSpace(kid)
		sec = strings.TrimSpace(sec)
		if !ok || kid == "" || sec == "" {
			return nil, fmt.Errorf("%w: invalid key entry", ErrInvalidToken)
		}
		if _, dup := out[kid]; dup {
			return nil, fmt.Errorf("%w: duplicate kid %q", ErrInvalidToken, kid)
		}
		out[kid] = sec
	}
	return out, nil
}

func (v *Verifier) Enabled() bool {
	return v != nil && (len(v.secret) > 0 || len(v.keys) > 0)
}

// SetRequireJTI ativa a obrigatoriedade do claim jti em todos os JWTs verificados.
func (v *Verifier) SetRequireJTI(required bool) {
	if v != nil {
		v.requireJTI = required
	}
}

// Verify valida JWT HS256 estrito emitido pelo PAM ou gateway interno.
func (v *Verifier) Verify(token string) (Principal, error) {
	if !v.Enabled() {
		return Principal{}, ErrInvalidToken
	}
	parts := strings.Split(token, ".")
	if len(parts) != 3 || parts[0] == "" || parts[1] == "" || parts[2] == "" {
		return Principal{}, ErrInvalidToken
	}

	hdrBytes, err := base64.RawURLEncoding.DecodeString(parts[0])
	if err != nil {
		return Principal{}, ErrInvalidToken
	}
	var hdr struct {
		Alg string `json:"alg"`
		Typ string `json:"typ"`
		Kid string `json:"kid,omitempty"`
	}
	if err := json.Unmarshal(hdrBytes, &hdr); err != nil || hdr.Alg != "HS256" {
		return Principal{}, ErrInvalidToken
	}

	verifySecret := v.secret
	if hdr.Kid != "" {
		ksec, ok := v.keys[hdr.Kid]
		if !ok || len(ksec) == 0 {
			return Principal{}, ErrInvalidToken
		}
		verifySecret = ksec
	} else if len(verifySecret) == 0 {
		return Principal{}, ErrInvalidToken
	}

	sigBytes, err := base64.RawURLEncoding.DecodeString(parts[2])
	if err != nil || len(sigBytes) != sha256.Size {
		return Principal{}, ErrInvalidToken
	}

	signingInput := parts[0] + "." + parts[1]
	mac := hmac.New(sha256.New, verifySecret)
	_, _ = mac.Write([]byte(signingInput))
	expectedSig := mac.Sum(nil)
	if subtle.ConstantTimeCompare(sigBytes, expectedSig) != 1 {
		return Principal{}, ErrInvalidToken
	}

	payloadBytes, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil {
		return Principal{}, ErrInvalidToken
	}
	var claims Claims
	if err := json.Unmarshal(payloadBytes, &claims); err != nil {
		return Principal{}, ErrInvalidToken
	}

	now := v.nowFn().UTC()
	if claims.Issuer != v.issuer || claims.Audience != v.audience || claims.Audience == AudienceGameEngine {
		return Principal{}, ErrInvalidToken
	}
	if claims.ExpiresAt <= 0 || now.Unix() > claims.ExpiresAt+int64(maxClockSkew.Seconds()) {
		return Principal{}, ErrInvalidToken
	}
	if claims.NotBefore < 0 || (claims.NotBefore > 0 && now.Unix()+int64(maxClockSkew.Seconds()) < claims.NotBefore) {
		return Principal{}, fmt.Errorf("%w: %w", ErrInvalidToken, ErrTokenNotYetValid)
	}
	if claims.IssuedAt > now.Unix()+int64(maxClockSkew.Seconds()) {
		return Principal{}, ErrInvalidToken
	}
	if v.requireJTI && strings.TrimSpace(claims.TokenID) == "" {
		return Principal{}, fmt.Errorf("%w: %w", ErrInvalidToken, ErrMissingJTI)
	}
	if !isValidSubject(claims.Subject) {
		return Principal{}, ErrInvalidToken
	}
	switch claims.Role {
	case RolePlayer, RoleService, RolePayoutService, RoleAuditor, RoleReconciler, RoleAdmin:
	default:
		return Principal{}, ErrInvalidToken
	}

	return Principal{
		Role:    claims.Role,
		Subject: claims.Subject,
		Issuer:  claims.Issuer,
		TokenID: claims.TokenID,
		Scopes:  claims.Scopes,
	}, nil
}

// SignHS256 assina um token JWT HS256 determinístico para testes, fixtures e scripts locais.
func SignHS256(secret string, claims Claims) (string, error) {
	return SignHS256WithKid("", secret, claims)
}

// SignHS256WithKid assina JWT HS256 incluindo opcionalmente o cabeçalho kid para rotação.
func SignHS256WithKid(kid, secret string, claims Claims) (string, error) {
	if secret == "" {
		return "", errors.New("empty signing secret")
	}
	if claims.Issuer == "" {
		claims.Issuer = DefaultIssuer
	}
	if claims.Audience == "" {
		claims.Audience = DefaultAudience
	}
	hdrObj := struct {
		Alg string `json:"alg"`
		Typ string `json:"typ"`
		Kid string `json:"kid,omitempty"`
	}{Alg: "HS256", Typ: "JWT", Kid: kid}
	hdrJSON, err := json.Marshal(hdrObj)
	if err != nil {
		return "", fmt.Errorf("marshal header: %w", err)
	}
	payloadJSON, err := json.Marshal(claims)
	if err != nil {
		return "", fmt.Errorf("marshal claims: %w", err)
	}
	signingInput := base64.RawURLEncoding.EncodeToString(hdrJSON) + "." + base64.RawURLEncoding.EncodeToString(payloadJSON)
	mac := hmac.New(sha256.New, []byte(secret))
	_, _ = mac.Write([]byte(signingInput))
	sig := base64.RawURLEncoding.EncodeToString(mac.Sum(nil))
	return signingInput + "." + sig, nil
}

func isValidSubject(sub string) bool {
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
