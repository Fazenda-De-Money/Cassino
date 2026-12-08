package auth

import (
	"encoding/base64"
	"errors"
	"strings"
	"testing"
	"time"
)

func TestVerifyHS256AndCanAccessOwner(t *testing.T) {
	const secret = "test-pam-hs256-secret-0123456789"
	v := NewVerifier(secret, DefaultIssuer, DefaultAudience)
	if !v.Enabled() {
		t.Fatal("expected verifier to be enabled")
	}

	now := time.Now().UTC()
	playerTok, err := SignHS256(secret, Claims{
		Issuer:    DefaultIssuer,
		Subject:   "player-a",
		Audience:  DefaultAudience,
		Role:      RolePlayer,
		TokenID:   "jti-1",
		Scopes:    []string{"wallet:read", "wallet:write"},
		IssuedAt:  now.Unix(),
		ExpiresAt: now.Add(5 * time.Minute).Unix(),
	})
	if err != nil {
		t.Fatalf("SignHS256 failed: %v", err)
	}
	p, err := v.Verify(playerTok)
	if err != nil {
		t.Fatalf("Verify valid player token failed: %v", err)
	}
	if p.Role != RolePlayer || p.Subject != "player-a" || p.TokenID != "jti-1" {
		t.Fatalf("unexpected principal: %+v", p)
	}
	if !p.CanAccessOwner("player-a") || p.CanAccessOwner("player-b") {
		t.Fatalf("unexpected CanAccessOwner behavior for player: %+v", p)
	}

	svcTok, err := SignHS256(secret, Claims{
		Issuer:    DefaultIssuer,
		Subject:   "game-engine",
		Audience:  DefaultAudience,
		Role:      RoleService,
		IssuedAt:  now.Unix(),
		ExpiresAt: now.Add(5 * time.Minute).Unix(),
	})
	if err != nil {
		t.Fatal(err)
	}
	sp, err := v.Verify(svcTok)
	if err != nil || !sp.CanAccessOwner("any-player") {
		t.Fatalf("service token verification failed: err=%v p=%+v", err, sp)
	}

	// Rejeicoes obrigatorias
	unsignedHdr := base64.RawURLEncoding.EncodeToString([]byte(`{"alg":"none","typ":"JWT"}`))
	parts := strings.Split(playerTok, ".")
	algNoneTok := unsignedHdr + "." + parts[1] + "."
	tamperedPayload := parts[0] + "." + base64.RawURLEncoding.EncodeToString([]byte(`{"iss":"core-zero-pam","aud":"core-zero-financial-core","sub":"player-b","role":"admin","iat":1,"exp":9999999999}`)) + "." + parts[2]

	expiredTok, _ := SignHS256(secret, Claims{
		Issuer:    DefaultIssuer,
		Subject:   "player-a",
		Audience:  DefaultAudience,
		Role:      RolePlayer,
		IssuedAt:  now.Add(-10 * time.Minute).Unix(),
		ExpiresAt: now.Add(-2 * time.Minute).Unix(),
	})
	wrongIssTok, _ := SignHS256(secret, Claims{
		Issuer:    "evil-pam",
		Subject:   "player-a",
		Audience:  DefaultAudience,
		Role:      RolePlayer,
		IssuedAt:  now.Unix(),
		ExpiresAt: now.Add(time.Minute).Unix(),
	})
	wrongAudTok, _ := SignHS256(secret, Claims{
		Issuer:    DefaultIssuer,
		Subject:   "player-a",
		Audience:  "other-service",
		Role:      RolePlayer,
		IssuedAt:  now.Unix(),
		ExpiresAt: now.Add(time.Minute).Unix(),
	})
	badRoleTok, _ := SignHS256(secret, Claims{
		Issuer:    DefaultIssuer,
		Subject:   "player-a",
		Audience:  DefaultAudience,
		Role:      "superadmin",
		IssuedAt:  now.Unix(),
		ExpiresAt: now.Add(time.Minute).Unix(),
	})
	emptySubTok, _ := SignHS256(secret, Claims{
		Issuer:    DefaultIssuer,
		Subject:   "   ",
		Audience:  DefaultAudience,
		Role:      RolePlayer,
		IssuedAt:  now.Unix(),
		ExpiresAt: now.Add(time.Minute).Unix(),
	})
	wrongKeyTok, _ := SignHS256("wrong-secret", Claims{
		Issuer:    DefaultIssuer,
		Subject:   "player-a",
		Audience:  DefaultAudience,
		Role:      RolePlayer,
		IssuedAt:  now.Unix(),
		ExpiresAt: now.Add(time.Minute).Unix(),
	})

	invalidCases := []struct {
		name  string
		token string
	}{
		{"empty", ""},
		{"alg_none", algNoneTok},
		{"tampered_payload", tamperedPayload},
		{"expired", expiredTok},
		{"wrong_issuer", wrongIssTok},
		{"wrong_audience", wrongAudTok},
		{"bad_role", badRoleTok},
		{"empty_sub", emptySubTok},
		{"wrong_secret", wrongKeyTok},
		{"malformed", "a.b"},
	}
	for _, tc := range invalidCases {
		if _, err := v.Verify(tc.token); err == nil {
			t.Fatalf("expected Verify(%s) to fail", tc.name)
		}
	}
}

func FuzzVerifyToken(f *testing.F) {
	const secret = "fuzz-pam-secret-1234567890"
	v := NewVerifier(secret, DefaultIssuer, DefaultAudience)
	valid, _ := SignHS256(secret, Claims{
		Issuer:    DefaultIssuer,
		Subject:   "fuzz-player",
		Audience:  DefaultAudience,
		Role:      RolePlayer,
		IssuedAt:  time.Now().UTC().Unix(),
		ExpiresAt: time.Now().UTC().Add(time.Hour).Unix(),
	})
	f.Add(valid)
	f.Add("eyJhbGciOiJub25lIn0.e30.")
	f.Add("not-a-jwt")
	f.Add("")

	f.Fuzz(func(t *testing.T, tok string) {
		p, err := v.Verify(tok)
		if err == nil {
			switch p.Role {
			case RolePlayer, RoleService, RolePayoutService, RoleAuditor, RoleReconciler, RoleAdmin:
			default:
				t.Fatalf("accepted invalid principal role: %+v", p)
			}
			if p.Subject == "" {
				t.Fatalf("accepted empty subject: %+v", p)
			}
		}
	})
}

func TestVerifyNBFRequireJTIAndScopes(t *testing.T) {
	const secret = "test-pam-hs256-secret-0123456789"
	v := NewVerifier(secret, DefaultIssuer, AudienceFinancialCore)
	v.SetRequireJTI(true)
	now := time.Now().UTC()

	// nbf futuro rejeitado
	futureNBF, _ := SignHS256(secret, Claims{
		Issuer: DefaultIssuer, Subject: "player-a", Audience: AudienceFinancialCore,
		Role: RolePlayer, TokenID: "jti-nbf-1", IssuedAt: now.Unix(),
		NotBefore: now.Add(2 * time.Minute).Unix(), ExpiresAt: now.Add(10 * time.Minute).Unix(),
	})
	if _, err := v.Verify(futureNBF); !errors.Is(err, ErrTokenNotYetValid) {
		t.Fatalf("expected ErrTokenNotYetValid, got %v", err)
	}

	// Sem jti rejeitado quando RequireJTI=true
	noJTI, _ := SignHS256(secret, Claims{
		Issuer: DefaultIssuer, Subject: "player-a", Audience: AudienceFinancialCore,
		Role: RolePlayer, IssuedAt: now.Unix(), ExpiresAt: now.Add(5 * time.Minute).Unix(),
	})
	if _, err := v.Verify(noJTI); !errors.Is(err, ErrMissingJTI) {
		t.Fatalf("expected ErrMissingJTI, got %v", err)
	}

	// Audiência do Game Engine explicitamente rejeitada
	engineAud, _ := SignHS256(secret, Claims{
		Issuer: DefaultIssuer, Subject: "svc:game-engine", Audience: AudienceGameEngine,
		Role: RoleService, TokenID: "jti-ge-1", IssuedAt: now.Unix(), ExpiresAt: now.Add(5 * time.Minute).Unix(),
	})
	if _, err := v.Verify(engineAud); err == nil {
		t.Fatalf("expected Game Engine audience rejected")
	}

	if HasScope(DefaultScopesForRole(RoleAuditor), ScopeAdminGrant) {
		t.Fatalf("auditor must not receive ScopeAdminGrant")
	}
	if !HasScope(DefaultScopesForRole(RolePayoutService), ScopeLedgerPayout) {
		t.Fatalf("payout_service must include ScopeLedgerPayout")
	}
}
