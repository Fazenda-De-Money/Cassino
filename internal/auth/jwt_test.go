package auth

import (
	"context"
	"encoding/base64"
	"errors"
	"strings"
	"testing"
	"time"
)

func TestJWTVerifier_ValidInvalidAlgIssAudExpScopesAndOwner(t *testing.T) {
	secret := "test-hs256-secret-32bytes-minimum"
	now := time.Date(2026, 12, 3, 18, 0, 0, 0, time.UTC)

	if DefaultAudience != "core-zero-game-engine" {
		t.Fatalf("DefaultAudience want core-zero-game-engine, got %q", DefaultAudience)
	}
	if _, err := NewStrictGameEngineJWTVerifier("short-secret", DefaultIssuer, DefaultAudience); !errors.Is(err, ErrWeakSigningSecret) {
		t.Fatalf("expected ErrWeakSigningSecret, got %v", err)
	}
	if _, err := NewStrictGameEngineJWTVerifier(secret, DefaultIssuer, ForbiddenFinancialCoreAudience); !errors.Is(err, ErrInvalidAudience) {
		t.Fatalf("expected ErrInvalidAudience for financial core, got %v", err)
	}
	if _, err := NewStrictGameEngineJWTVerifier(secret, DefaultIssuer, ForbiddenBackofficeAudience); !errors.Is(err, ErrInvalidAudience) {
		t.Fatalf("expected ErrInvalidAudience for backoffice, got %v", err)
	}

	v, err := NewStrictGameEngineJWTVerifier(secret, DefaultIssuer, DefaultAudience)
	if err != nil {
		t.Fatal(err)
	}
	v.nowFn = func() time.Time { return now }

	validTok, err := SignHS256(secret, JWTClaims{
		Subject:   "player-alice",
		Audience:  DefaultAudience,
		Role:      RolePlayer,
		Scopes:    []string{ScopeSessionWrite, ScopeRoundPlay, ScopeRoundRead},
		IssuedAt:  now.Add(-10 * time.Second).Unix(),
		ExpiresAt: now.Add(5 * time.Minute).Unix(),
	})
	if err != nil {
		t.Fatal(err)
	}
	p, err := v.Verify(validTok)
	if err != nil {
		t.Fatalf("valid token rejected: %v", err)
	}
	if err := p.AuthorizePlayerAction("player-alice", ScopeRoundPlay); err != nil {
		t.Fatalf("alice action with scope should pass: %v", err)
	}
	if err := p.AuthorizePlayerAction("player-bob", ScopeRoundPlay); !errors.Is(err, ErrForbiddenOwner) {
		t.Fatalf("expected ErrForbiddenOwner on cross-user access, got %v", err)
	}

	// Token destinado ao Financial Core ou Backoffice deve falhar
	for _, foreignAud := range []string{ForbiddenFinancialCoreAudience, ForbiddenBackofficeAudience, ForbiddenPlayerBFFAudience, "other-service"} {
		badAudTok, _ := SignHS256(secret, JWTClaims{
			Subject:   "player-alice",
			Audience:  foreignAud,
			Role:      RolePlayer,
			Scopes:    []string{ScopeRoundPlay},
			IssuedAt:  now.Unix(),
			ExpiresAt: now.Add(5 * time.Minute).Unix(),
		})
		if _, err := v.Verify(badAudTok); !errors.Is(err, ErrInvalidJWT) {
			t.Fatalf("expected ErrInvalidJWT on foreign aud %q, got %v", foreignAud, err)
		}
	}

	// Token expirado
	expTok, _ := SignHS256(secret, JWTClaims{
		Subject:   "player-alice",
		Role:      RolePlayer,
		Scopes:    []string{ScopeRoundPlay},
		IssuedAt:  now.Add(-5 * time.Minute).Unix(),
		ExpiresAt: now.Add(-45 * time.Second).Unix(),
	})
	if _, err := v.Verify(expTok); !errors.Is(err, ErrInvalidJWT) {
		t.Fatalf("expected ErrInvalidJWT on expired token, got %v", err)
	}

	// Issuer inválido
	badIssTok, _ := SignHS256(secret, JWTClaims{
		Issuer:    "evil-issuer",
		Subject:   "player-alice",
		Role:      RolePlayer,
		Scopes:    []string{ScopeRoundPlay},
		IssuedAt:  now.Unix(),
		ExpiresAt: now.Add(5 * time.Minute).Unix(),
	})
	if _, err := v.Verify(badIssTok); !errors.Is(err, ErrInvalidJWT) {
		t.Fatalf("expected ErrInvalidJWT on invalid issuer, got %v", err)
	}

	// Algoritmos incompatíveis (none / RS256 / HS384 / HS512)
	parts := strings.Split(validTok, ".")
	for _, alg := range []string{"none", "RS256", "HS384", "HS512"} {
		badHdr := base64.RawURLEncoding.EncodeToString([]byte(`{"alg":"` + alg + `","typ":"JWT"}`))
		if _, err := v.Verify(badHdr + "." + parts[1] + "." + parts[2]); !errors.Is(err, ErrInvalidJWT) {
			t.Fatalf("expected ErrInvalidJWT on alg=%s, got %v", alg, err)
		}
	}

	// Assinatura adulterada ou outro segredo
	wrongSecretTok, _ := SignHS256("other-hs256-secret-32bytes-minimum", JWTClaims{
		Subject:   "player-alice",
		Role:      RolePlayer,
		Scopes:    []string{ScopeRoundPlay},
		IssuedAt:  now.Unix(),
		ExpiresAt: now.Add(5 * time.Minute).Unix(),
	})
	if _, err := v.Verify(wrongSecretTok); !errors.Is(err, ErrInvalidJWT) {
		t.Fatalf("expected ErrInvalidJWT on wrong secret, got %v", err)
	}
	if _, err := v.Verify(validTok + "x"); !errors.Is(err, ErrInvalidJWT) {
		t.Fatalf("expected ErrInvalidJWT on tampered sig, got %v", err)
	}

	// Scopes ausentes, incorretos ou wildcard "*"
	noScopeTok, _ := SignHS256(secret, JWTClaims{
		Subject:   "player-alice",
		Role:      RolePlayer,
		Scopes:    []string{"*", ScopeSessionWrite},
		IssuedAt:  now.Unix(),
		ExpiresAt: now.Add(5 * time.Minute).Unix(),
	})
	noScopeP, err := v.Verify(noScopeTok)
	if err != nil {
		t.Fatalf("token verification should succeed before scope check: %v", err)
	}
	if err := noScopeP.AuthorizePlayerAction("player-alice", ScopeRoundPlay); !errors.Is(err, ErrInsufficientScope) {
		t.Fatalf("expected ErrInsufficientScope, got %v", err)
	}
	if err := noScopeP.AuthorizeServiceRead(ScopeRoundRead); !errors.Is(err, ErrInsufficientScope) {
		t.Fatalf("player token cannot invoke internal service read: %v", err)
	}

	// Chamada interna legítima de serviço vs sem scope interno
	svcPrincipal := JWTPrincipal{Role: RoleService, Subject: "pam-worker", Scopes: []string{ScopeServiceInternal, ScopeRoundRead}}
	if err := svcPrincipal.AuthorizeServiceRead(ScopeRoundRead); err != nil {
		t.Fatalf("service with internal+read scopes should pass: %v", err)
	}
	svcNoInternal := JWTPrincipal{Role: RoleService, Subject: "pam-worker", Scopes: []string{ScopeRoundRead}}
	if err := svcNoInternal.AuthorizeServiceRead(ScopeRoundRead); !errors.Is(err, ErrInsufficientScope) {
		t.Fatalf("service without %s must fail: %v", ScopeServiceInternal, err)
	}
}

type failingRevocationChecker struct{}

func (failingRevocationChecker) IsRevoked(context.Context, string) (bool, error) {
	return false, errors.New("backend offline")
}

func TestJWTVerifier_NBFRequireJTIAndFailClosedRevocation(t *testing.T) {
	secret := "test-hs256-secret-32bytes-minimum"
	now := time.Date(2026, 12, 4, 10, 0, 0, 0, time.UTC)

	v, err := NewStrictGameEngineJWTVerifier(secret, DefaultIssuer, DefaultAudience)
	if err != nil {
		t.Fatal(err)
	}
	v.nowFn = func() time.Time { return now }
	revoker := NewInMemoryRevocationChecker("jti-revoked-01")
	v.SetRequireJTI(true).SetRevocationChecker(revoker)

	// nbf no futuro além do skew -> ErrTokenNotYetValid
	nbfTok, _ := SignHS256(secret, JWTClaims{
		Subject:   "player-alice",
		Audience:  DefaultAudience,
		Role:      RolePlayer,
		TokenID:   "jti-future",
		IssuedAt:  now.Unix(),
		NotBefore: now.Add(2 * time.Minute).Unix(),
		ExpiresAt: now.Add(10 * time.Minute).Unix(),
	})
	if _, err := v.VerifyContext(context.Background(), nbfTok); !errors.Is(err, ErrTokenNotYetValid) {
		t.Fatalf("expected ErrTokenNotYetValid, got %v", err)
	}

	// Sem JTI com RequireJTI=true -> ErrMissingJTI
	noJtiTok, _ := SignHS256(secret, JWTClaims{
		Subject:   "player-alice",
		Audience:  DefaultAudience,
		Role:      RolePlayer,
		IssuedAt:  now.Unix(),
		ExpiresAt: now.Add(5 * time.Minute).Unix(),
	})
	if _, err := v.VerifyContext(context.Background(), noJtiTok); !errors.Is(err, ErrMissingJTI) {
		t.Fatalf("expected ErrMissingJTI, got %v", err)
	}

	// Token revogado -> ErrTokenRevoked
	revTok, _ := SignHS256(secret, JWTClaims{
		Subject:   "player-alice",
		Audience:  DefaultAudience,
		Role:      RolePlayer,
		TokenID:   "jti-revoked-01",
		IssuedAt:  now.Unix(),
		ExpiresAt: now.Add(5 * time.Minute).Unix(),
	})
	if _, err := v.VerifyContext(context.Background(), revTok); !errors.Is(err, ErrTokenRevoked) {
		t.Fatalf("expected ErrTokenRevoked, got %v", err)
	}

	// Token válido com JTI ativo + revogação dinâmica posterior
	goodTok, _ := SignHS256(secret, JWTClaims{
		Subject:   "player-alice",
		Audience:  DefaultAudience,
		Role:      RolePlayer,
		TokenID:   "jti-active-01",
		IssuedAt:  now.Unix(),
		NotBefore: now.Unix(),
		ExpiresAt: now.Add(5 * time.Minute).Unix(),
	})
	if _, err := v.VerifyContext(context.Background(), goodTok); err != nil {
		t.Fatalf("active JTI should pass: %v", err)
	}
	revoker.Revoke("jti-active-01")
	if _, err := v.VerifyContext(context.Background(), goodTok); !errors.Is(err, ErrTokenRevoked) {
		t.Fatalf("revoked dynamically want ErrTokenRevoked, got %v", err)
	}

	// Store indisponível -> ErrRevocationUnavailable (fail-closed)
	v.SetRevocationChecker(failingRevocationChecker{})
	if _, err := v.VerifyContext(context.Background(), goodTok); !errors.Is(err, ErrRevocationUnavailable) {
		t.Fatalf("unavailable revocation store want ErrRevocationUnavailable, got %v", err)
	}
}
