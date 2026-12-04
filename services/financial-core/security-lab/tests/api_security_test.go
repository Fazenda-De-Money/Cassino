package securitylab_test

import (
	"errors"
	"testing"
	"time"

	authz "github.com/core-zero/financial-core/security-lab/authorization"
)

func TestAPISecurityAll13VectorsAndProhibitedAdminOps(t *testing.T) {
	baseNow := time.Date(2026, 12, 3, 23, 0, 0, 0, time.UTC)
	now := baseNow
	guard := authz.NewGuard([]byte("lab-api-guard-key-05b-32bytes!!!"), func() time.Time { return now })

	sign := func(c authz.TokenClaims) string {
		tok, err := guard.SignToken(c)
		if err != nil {
			t.Fatalf("sign token: %v", err)
		}
		return tok
	}

	tokPlayerA := sign(authz.TokenClaims{
		Issuer: "core-zero-pam-player", Subject: "player_a", Audience: authz.AudFinancialCore,
		Role: "PLAYER", Scopes: []string{"wallet:read"}, TokenID: "jti-a1", IssuedAt: now.Unix(), ExpiresAt: now.Add(10 * time.Minute).Unix(),
	})
	tokAdmin := sign(authz.TokenClaims{
		Issuer: "core-zero-pam-admin", Subject: "access_admin_01", Audience: authz.AudAdminAPI,
		Role: "ACCESS_ADMIN", Scopes: []string{"admin:users:read", "admin:roles:manage"}, MFAVerified: true,
		TokenID: "jti-adm1", IssuedAt: now.Unix(), ExpiresAt: now.Add(10 * time.Minute).Unix(),
	})
	tokSupport := sign(authz.TokenClaims{
		Issuer: "core-zero-pam-admin", Subject: "support_01", Audience: authz.AudAdminAPI,
		Role: "SUPPORT", Scopes: []string{"admin:users:read"}, MFAVerified: true,
		TokenID: "jti-sup1", IssuedAt: now.Unix(), ExpiresAt: now.Add(10 * time.Minute).Unix(),
	})
	tokExpired := sign(authz.TokenClaims{
		Issuer: "core-zero-pam-player", Subject: "player_a", Audience: authz.AudFinancialCore,
		Role: "PLAYER", Scopes: []string{"wallet:read"}, TokenID: "jti-exp", IssuedAt: now.Add(-20 * time.Minute).Unix(), ExpiresAt: now.Add(-5 * time.Minute).Unix(),
	})
	tokSvcFC := sign(authz.TokenClaims{
		Issuer: "core-zero-pam-svc", Subject: "svc:payment-sim", Audience: authz.AudFinancialCore,
		Role: "INTERNAL_SERVICE", Scopes: []string{"ledger:transfer"}, TokenID: "jti-svc1", IssuedAt: now.Unix(), ExpiresAt: now.Add(10 * time.Minute).Unix(),
	})

	// 1 & 4. BOLA/IDOR e Escalada Horizontal: Player A lê A, falha ao tentar B
	cPlayerA, err := guard.VerifyToken(tokPlayerA, "core-zero-pam-player", authz.AudFinancialCore)
	if err != nil {
		t.Fatalf("verify player_a failed: %v", err)
	}
	if err := authz.AuthorizeObjectAccess(cPlayerA, "player_a", "wallet:read"); err != nil {
		t.Fatalf("player_a own wallet denied: %v", err)
	}
	if err := authz.AuthorizeObjectAccess(cPlayerA, "player_b", "wallet:read"); !errors.Is(err, authz.ErrForbidden) {
		t.Fatalf("expected BOLA forbidden for player_b, got %v", err)
	}

	// 2 & 5. BFLA e Escalada Vertical: Player e Support sem escopo são bloqueados
	cSupport, err := guard.VerifyToken(tokSupport, "core-zero-pam-admin", authz.AudAdminAPI)
	if err != nil {
		t.Fatalf("verify support failed: %v", err)
	}
	if err := authz.AuthorizeAdminFunction(cPlayerA, "list_users", "SUPPORT", "admin:users:read"); !errors.Is(err, authz.ErrForbidden) {
		t.Fatalf("expected BFLA forbidden for player, got %v", err)
	}
	if err := authz.AuthorizeAdminFunction(cSupport, "grant_role", "ACCESS_ADMIN", "admin:roles:manage"); !errors.Is(err, authz.ErrForbidden) {
		t.Fatalf("expected vertical escalation forbidden for support, got %v", err)
	}

	// 3, 6 & 7. Mass Assignment, manipulação de owner_id e manipulação de role no body
	if _, err := authz.DecodeStrictProfileUpdate([]byte(`{"display_name":"Valido"}`)); err != nil {
		t.Fatalf("valid strict update failed: %v", err)
	}
	for _, badBody := range []string{
		`{"display_name":"Hack","owner_id":"player_b"}`,
		`{"display_name":"Hack","role":"ACCESS_ADMIN"}`,
		`{"display_name":"Hack","balance":999999}`,
	} {
		if _, err := authz.DecodeStrictProfileUpdate([]byte(badBody)); !errors.Is(err, authz.ErrMassAssignment) {
			t.Fatalf("expected mass assignment rejection for %s, got %v", badBody, err)
		}
	}

	// 8 & 9. Tokens Expirados e Revogados
	if _, err := guard.VerifyToken(tokExpired, "core-zero-pam-player", authz.AudFinancialCore); !errors.Is(err, authz.ErrUnauthenticated) {
		t.Fatalf("expected expired token rejected, got %v", err)
	}
	guard.RevokeJTI("jti-a1")
	if _, err := guard.VerifyToken(tokPlayerA, "core-zero-pam-player", authz.AudFinancialCore); !errors.Is(err, authz.ErrUnauthenticated) {
		t.Fatalf("expected revoked JTI rejected, got %v", err)
	}

	// 10 & 11. Replay de nonce e Conflito de Idempotência
	if err := guard.CheckReplayNonce("nonce-1"); err != nil {
		t.Fatalf("first nonce failed: %v", err)
	}
	if err := guard.CheckReplayNonce("nonce-1"); !errors.Is(err, authz.ErrReplayDetected) {
		t.Fatalf("expected replay rejection, got %v", err)
	}
	if err := guard.CheckIdempotency("transfer", "idem-1", []byte(`{"amount":100}`)); err != nil {
		t.Fatalf("first idempotency failed: %v", err)
	}
	if err := guard.CheckIdempotency("transfer", "idem-1", []byte(`{"amount":100}`)); err != nil {
		t.Fatalf("same-body idempotency replay failed: %v", err)
	}
	if err := guard.CheckIdempotency("transfer", "idem-1", []byte(`{"amount":999}`)); !errors.Is(err, authz.ErrIdempotencyConflict) {
		t.Fatalf("expected idempotency conflict, got %v", err)
	}

	// 12. Redação contra vazamento de credenciais
	red := authz.RedactSensitive(map[string]string{
		"Authorization": "Bearer segredo",
		"Cookie":        "cz_admin_sid=abc",
		"X-API-Key":     "cz-key",
		"correlation":   "corr-123",
	})
	if red["Authorization"] != "[REDACTED]" || red["Cookie"] != "[REDACTED]" || red["X-API-Key"] != "[REDACTED]" || red["correlation"] != "corr-123" {
		t.Fatalf("unexpected redaction output: %+v", red)
	}

	// 13. Confusão entre tokens de serviços (token do Financial Core rejeitado em Game Engine e Admin)
	if _, err := guard.VerifyToken(tokSvcFC, "core-zero-pam-svc", authz.AudGameEngine); !errors.Is(err, authz.ErrUnauthenticated) {
		t.Fatalf("expected service audience confusion rejection, got %v", err)
	}
	if _, err := guard.VerifyToken(tokSvcFC, "core-zero-pam-svc", authz.AudFinancialCore); err != nil {
		t.Fatalf("expected matching service audience acceptance, got %v", err)
	}

	// Proibições absolutas no Backoffice (mesmo para ACCESS_ADMIN com MFA!)
	cAdmin, err := guard.VerifyToken(tokAdmin, "core-zero-pam-admin", authz.AudAdminAPI)
	if err != nil {
		t.Fatalf("verify admin failed: %v", err)
	}
	for _, op := range []string{"override_rng_outcome", "set_player_rtp", "direct_balance_edit", "arbitrary_password_reset"} {
		if err := authz.AuthorizeAdminFunction(cAdmin, op, "ACCESS_ADMIN", "admin:roles:manage"); !errors.Is(err, authz.ErrProhibitedAdminOp) {
			t.Fatalf("expected prohibited op %s blocked, got %v", op, err)
		}
	}
}
