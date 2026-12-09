package api_test

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"sort"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/core-zero/financial-core/internal/api"
	"github.com/core-zero/financial-core/internal/auth"
	"github.com/core-zero/financial-core/internal/ledger"
	"github.com/core-zero/financial-core/internal/telemetry"
	"github.com/core-zero/financial-core/internal/testutil"
)

type failingRevocationStore struct{}

func (failingRevocationStore) IsRevoked(context.Context, string) (bool, error) {
	return false, errors.New("revocation db offline")
}

func (failingRevocationStore) Revoke(context.Context, auth.RevocationRecord) error {
	return errors.New("revocation db offline")
}

func assertStatusAndCode(t *testing.T, resp *http.Response, wantStatus int, wantCode string) {
	t.Helper()
	defer func() { _ = resp.Body.Close() }()
	var payload map[string]string
	_ = json.NewDecoder(resp.Body).Decode(&payload)
	if resp.StatusCode != wantStatus {
		t.Fatalf("status=%d want=%d code=%q err=%q", resp.StatusCode, wantStatus, payload["code"], payload["error"])
	}
	if wantCode != "" && payload["code"] != wantCode {
		t.Fatalf("code=%q want=%q body=%v", payload["code"], wantCode, payload)
	}
}

func TestHardenedTokenValidationScopesAndRevocation(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	t.Cleanup(cancel)

	env, err := testutil.StartHardenedEnv(ctx, 16)
	if err != nil {
		t.Fatalf("StartHardenedEnv: %v", err)
	}
	t.Cleanup(env.Close)

	tel, err := telemetry.New("core-zero-06a-auth", env.RuntimePool)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = tel.Shutdown(context.Background()) })

	var logBuf bytes.Buffer
	logger := slog.New(slog.NewJSONHandler(&logBuf, nil))
	svc := ledger.NewService(env.RuntimePool, nil, tel)
	if err := svc.SeedSystemAccounts(ctx); err != nil {
		t.Fatal(err)
	}

	const (
		secret    = "06a-hardened-jwt-secret-32-bytes-ok"
		clientKey = "06a-client-key-secret"
		payoutKey = "06a-payout-key-secret"
		adminKey  = "06a-admin-key-secret"
	)
	revStore := auth.NewPGRevocationStore(env.RuntimePool)
	authCfg := api.AuthConfig{
		ClientAPIKey:    clientKey,
		PayoutAPIKey:    payoutKey,
		AdminAPIKey:     adminKey,
		TokenSecret:     secret,
		TokenIssuer:     auth.DefaultIssuer,
		TokenAudience:   auth.AudienceFinancialCore,
		RequireJTI:      true,
		EnforceScopes:   true,
		RevocationStore: revStore,
	}
	srv := api.NewServer(svc, env.RuntimePool, nil, tel, logger, authCfg)
	ts := httptest.NewServer(srv.Handler())
	t.Cleanup(ts.Close)

	now := time.Now().UTC()
	sign := func(c auth.Claims) string {
		if c.Issuer == "" {
			c.Issuer = auth.DefaultIssuer
		}
		if c.Audience == "" {
			c.Audience = auth.AudienceFinancialCore
		}
		if c.IssuedAt == 0 {
			c.IssuedAt = now.Unix()
		}
		if c.ExpiresAt == 0 {
			c.ExpiresAt = now.Add(5 * time.Minute).Unix()
		}
		tok, signErr := auth.SignHS256(secret, c)
		if signErr != nil {
			t.Fatalf("SignHS256: %v", signErr)
		}
		return tok
	}

	// Setup carteiras pA e pB + saldo via Admin JWT
	tokAdmin := sign(auth.Claims{Subject: "admin-06a", Role: auth.RoleAdmin, TokenID: "jti-admin-1", Scopes: auth.DefaultScopesForRole(auth.RoleAdmin)})
	tokA := sign(auth.Claims{Subject: "auth-pA", Role: auth.RolePlayer, TokenID: "jti-pA-1", Scopes: auth.DefaultScopesForRole(auth.RolePlayer)})
	tokB := sign(auth.Claims{Subject: "auth-pB", Role: auth.RolePlayer, TokenID: "jti-pB-1", Scopes: auth.DefaultScopesForRole(auth.RolePlayer)})

	rA := doReqBearer(t, http.MethodPost, ts.URL+"/v1/wallets", "06a-cw-a", tokA, nil, map[string]any{"owner_id": "auth-pA", "currency": "FCRED"})
	var wA ledger.WalletDTO
	_ = json.NewDecoder(rA.Body).Decode(&wA)
	_ = rA.Body.Close()
	if rA.StatusCode != http.StatusCreated {
		t.Fatalf("create wallet A status=%d", rA.StatusCode)
	}
	rB := doReqBearer(t, http.MethodPost, ts.URL+"/v1/wallets", "06a-cw-b", tokB, nil, map[string]any{"owner_id": "auth-pB", "currency": "FCRED"})
	var wB ledger.WalletDTO
	_ = json.NewDecoder(rB.Body).Decode(&wB)
	_ = rB.Body.Close()
	if rB.StatusCode != http.StatusCreated {
		t.Fatalf("create wallet B status=%d", rB.StatusCode)
	}
	rG := doReqBearer(t, http.MethodPost, ts.URL+"/v1/grants", "06a-gr-a", tokAdmin, nil, map[string]any{"wallet_id": wA.ID, "amount": 5000, "reference_id": "06a-seed"})
	assertStatusAndCode(t, rG, http.StatusCreated, "")

	// Rejeições de claims JWT: aud incorreta (game-engine), iss errado, sub vazio, exp vencido, nbf futuro, sem jti
	invalidTokens := []struct {
		name  string
		token string
	}{
		{"wrong_aud_game_engine", sign(auth.Claims{Subject: "auth-pA", Audience: auth.AudienceGameEngine, Role: auth.RolePlayer, TokenID: "jti-bad-aud"})},
		{"wrong_issuer", sign(auth.Claims{Issuer: "rogue-issuer", Subject: "auth-pA", Role: auth.RolePlayer, TokenID: "jti-bad-iss"})},
		{"empty_sub", sign(auth.Claims{Subject: "", Role: auth.RolePlayer, TokenID: "jti-no-sub"})},
		{"expired", sign(auth.Claims{Subject: "auth-pA", Role: auth.RolePlayer, TokenID: "jti-exp", IssuedAt: now.Add(-10 * time.Minute).Unix(), ExpiresAt: now.Add(-1 * time.Minute).Unix()})},
		{"future_nbf", sign(auth.Claims{Subject: "auth-pA", Role: auth.RolePlayer, TokenID: "jti-nbf", NotBefore: now.Add(2 * time.Minute).Unix()})},
		{"missing_jti", sign(auth.Claims{Subject: "auth-pA", Role: auth.RolePlayer})},
	}
	for _, tc := range invalidTokens {
		resp := doReqBearer(t, http.MethodGet, ts.URL+"/v1/wallets/"+wA.ID.String(), "", tc.token, nil, nil)
		assertStatusAndCode(t, resp, http.StatusUnauthorized, "unauthorized")
	}

	// Envio simultâneo de X-API-Key + Authorization: Bearer ou cabeçalhos duplicados deve falhar fechado (AUDIT-A-HIGH-002)
	assertStatusAndCode(
		t,
		doReqBearer(t, http.MethodGet, ts.URL+"/v1/wallets/"+wB.ID.String(), "", tokA, map[string]string{"X-API-Key": clientKey}, nil),
		http.StatusUnauthorized,
		"unauthorized",
	)
	dupAuthReq, dupErr := http.NewRequest(http.MethodGet, ts.URL+"/v1/wallets/"+wA.ID.String(), nil)
	if dupErr != nil {
		t.Fatal(dupErr)
	}
	dupAuthReq.Header.Add("Authorization", "Bearer "+tokA)
	dupAuthReq.Header.Add("Authorization", "Bearer "+tokAdmin)
	dupAuthResp, dupDoErr := http.DefaultClient.Do(dupAuthReq)
	if dupDoErr != nil {
		t.Fatal(dupDoErr)
	}
	assertStatusAndCode(t, dupAuthResp, http.StatusUnauthorized, "unauthorized")

	dupKeyReq, dupKeyErr := http.NewRequest(http.MethodGet, ts.URL+"/v1/wallets/"+wA.ID.String(), nil)
	if dupKeyErr != nil {
		t.Fatal(dupKeyErr)
	}
	dupKeyReq.Header.Add("X-API-Key", clientKey)
	dupKeyReq.Header.Add("X-API-Key", adminKey)
	dupKeyResp, dupKeyDoErr := http.DefaultClient.Do(dupKeyReq)
	if dupKeyDoErr != nil {
		t.Fatal(dupKeyDoErr)
	}
	assertStatusAndCode(t, dupKeyResp, http.StatusUnauthorized, "unauthorized")

	// Matriz de scopes: token player só com wallet:read lê carteira (200) mas falha POST /v1/transfers (403)
	tokReadOnly := sign(auth.Claims{Subject: "auth-pA", Role: auth.RolePlayer, TokenID: "jti-pA-ro", Scopes: []string{auth.ScopeWalletRead}})
	assertStatusAndCode(t, doReqBearer(t, http.MethodGet, ts.URL+"/v1/wallets/"+wA.ID.String(), "", tokReadOnly, nil, nil), http.StatusOK, "")
	assertStatusAndCode(t, doReqBearer(t, http.MethodPost, ts.URL+"/v1/transfers", "06a-ro-tx", tokReadOnly, nil, map[string]any{
		"from_wallet_id": wA.ID, "to_wallet_id": wB.ID, "amount": 100, "currency": "FCRED", "reference_id": "ro",
	}), http.StatusForbidden, "insufficient_scope")

	// Papéis mínimos RoleAuditor e RoleReconciler
	tokAuditor := sign(auth.Claims{Subject: "aud-1", Role: auth.RoleAuditor, TokenID: "jti-aud-1", Scopes: auth.DefaultScopesForRole(auth.RoleAuditor)})
	assertStatusAndCode(t, doReqBearer(t, http.MethodGet, ts.URL+"/v1/audit-events", "", tokAuditor, nil, nil), http.StatusOK, "")
	assertStatusAndCode(t, doReqBearer(t, http.MethodGet, ts.URL+"/v1/reconciliations", "", tokAuditor, nil, nil), http.StatusOK, "")
	assertStatusAndCode(t, doReqBearer(t, http.MethodGet, ts.URL+"/v1/outbox-events", "", tokAuditor, nil, nil), http.StatusOK, "")
	assertStatusAndCode(t, doReqBearer(t, http.MethodPost, ts.URL+"/v1/reconciliations", "", tokAuditor, nil, nil), http.StatusForbidden, "forbidden")

	tokReconciler := sign(auth.Claims{Subject: "rec-1", Role: auth.RoleReconciler, TokenID: "jti-rec-1", Scopes: auth.DefaultScopesForRole(auth.RoleReconciler)})
	assertStatusAndCode(t, doReqBearer(t, http.MethodPost, ts.URL+"/v1/reconciliations", "", tokReconciler, nil, nil), http.StatusCreated, "")
	assertStatusAndCode(t, doReqBearer(t, http.MethodGet, ts.URL+"/v1/reconciliations", "", tokReconciler, nil, nil), http.StatusOK, "")
	assertStatusAndCode(t, doReqBearer(t, http.MethodGet, ts.URL+"/v1/audit-events", "", tokReconciler, nil, nil), http.StatusForbidden, "forbidden")

	// Revogação persistida em Postgres: revogar tokA -> 401 token_revoked
	assertStatusAndCode(t, doReqBearer(t, http.MethodPost, ts.URL+"/v1/auth/revocations", "", tokAdmin, nil, map[string]any{
		"jti": "jti-pA-1", "subject": "auth-pA", "reason": "06a test revoke",
	}), http.StatusCreated, "")
	assertStatusAndCode(t, doReqBearer(t, http.MethodGet, ts.URL+"/v1/wallets/"+wA.ID.String(), "", tokA, nil, nil), http.StatusUnauthorized, "token_revoked")

	// Fail-closed quando store de revogação está indisponível -> 503 revocation_unavailable
	failCfg := authCfg
	failCfg.RevocationStore = failingRevocationStore{}
	tsFail := httptest.NewServer(api.NewServer(svc, env.RuntimePool, nil, tel, logger, failCfg).Handler())
	t.Cleanup(tsFail.Close)
	assertStatusAndCode(t, doReqBearer(t, http.MethodGet, tsFail.URL+"/v1/wallets/"+wB.ID.String(), "", tokB, nil, nil), http.StatusServiceUnavailable, "revocation_unavailable")

	// Logs estruturados não podem vazar segredos nem JWTs crus
	logs := logBuf.String()
	for _, forbiddenSecret := range []string{secret, clientKey, payoutKey, adminKey, tokA, tokAdmin} {
		if strings.Contains(logs, forbiddenSecret) {
			t.Fatalf("structured logs leaked sensitive secret %q", forbiddenSecret)
		}
	}
}

func TestHardenedFinancialIntegrityAndBaselineComparison(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 90*time.Second)
	t.Cleanup(cancel)

	env, err := testutil.StartHardenedEnv(ctx, 16)
	if err != nil {
		t.Fatalf("StartHardenedEnv: %v", err)
	}
	t.Cleanup(env.Close)

	tel, err := telemetry.New("core-zero-06a-perf", env.RuntimePool)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = tel.Shutdown(context.Background()) })

	// 1. Integridade transacional sob runtime endurecido (cz_fc_runtime + FORCE RLS + JWT scopes + PG revocation)
	hardSvc := ledger.NewService(env.RuntimePool, nil, tel)
	if err := hardSvc.SeedSystemAccounts(ctx); err != nil {
		t.Fatal(err)
	}
	const secret = "06a-integrity-jwt-secret-32-bytes"
	hardSrv := api.NewServer(hardSvc, env.RuntimePool, nil, tel, nil, api.AuthConfig{
		ClientAPIKey: "client-key-int", AdminAPIKey: "admin-key-int", TokenSecret: secret, TokenIssuer: auth.DefaultIssuer,
		TokenAudience: auth.AudienceFinancialCore, RequireJTI: true, EnforceScopes: true,
		RevocationStore: auth.NewPGRevocationStore(env.RuntimePool),
	})
	tsHard := httptest.NewServer(hardSrv.Handler())
	t.Cleanup(tsHard.Close)

	now := time.Now().UTC()
	tokA, _ := auth.SignHS256(secret, auth.Claims{Issuer: auth.DefaultIssuer, Subject: "int-a", Audience: auth.AudienceFinancialCore, Role: auth.RolePlayer, TokenID: "jti-int-a", IssuedAt: now.Unix(), ExpiresAt: now.Add(5 * time.Minute).Unix(), Scopes: auth.DefaultScopesForRole(auth.RolePlayer)})
	tokB, _ := auth.SignHS256(secret, auth.Claims{Issuer: auth.DefaultIssuer, Subject: "int-b", Audience: auth.AudienceFinancialCore, Role: auth.RolePlayer, TokenID: "jti-int-b", IssuedAt: now.Unix(), ExpiresAt: now.Add(5 * time.Minute).Unix(), Scopes: auth.DefaultScopesForRole(auth.RolePlayer)})

	wA := decodeWallet(t, doReqBearer(t, http.MethodPost, tsHard.URL+"/v1/wallets", "int-cw-a", tokA, nil, map[string]any{"owner_id": "int-a", "currency": "FCRED"}), http.StatusCreated)
	wB := decodeWallet(t, doReqBearer(t, http.MethodPost, tsHard.URL+"/v1/wallets", "int-cw-b", tokB, nil, map[string]any{"owner_id": "int-b", "currency": "FCRED"}), http.StatusCreated)
	assertStatusAndCode(t, doReqWithKey(t, http.MethodPost, tsHard.URL+"/v1/grants", "int-gr-a", "admin-key-int", map[string]any{"wallet_id": wA.ID, "amount": 20000, "reference_id": "seed"}), http.StatusCreated, "")

	// Idempotência (201, replay true, conflito 409)
	txBody := map[string]any{"from_wallet_id": wA.ID, "to_wallet_id": wB.ID, "amount": 500, "currency": "FCRED", "reference_id": "idem-1"}
	r1 := doReqBearer(t, http.MethodPost, tsHard.URL+"/v1/transfers", "int-idem-1", tokA, nil, txBody)
	var tx1 ledger.TransactionDTO
	_ = json.NewDecoder(r1.Body).Decode(&tx1)
	_ = r1.Body.Close()
	if r1.StatusCode != http.StatusCreated {
		t.Fatalf("idem first status=%d", r1.StatusCode)
	}
	r2 := doReqBearer(t, http.MethodPost, tsHard.URL+"/v1/transfers", "int-idem-1", tokA, nil, txBody)
	if r2.StatusCode != http.StatusCreated || r2.Header.Get("Idempotent-Replay") != "true" {
		t.Fatalf("idem replay failed status=%d header=%q", r2.StatusCode, r2.Header.Get("Idempotent-Replay"))
	}
	_ = r2.Body.Close()
	assertStatusAndCode(t, doReqBearer(t, http.MethodPost, tsHard.URL+"/v1/transfers", "int-idem-1", tokA, nil, map[string]any{
		"from_wallet_id": wA.ID, "to_wallet_id": wB.ID, "amount": 501, "currency": "FCRED", "reference_id": "idem-1",
	}), http.StatusConflict, "idempotency_conflict")

	// Concorrência (20 transferências simultâneas de 100)
	var wg sync.WaitGroup
	var concOK atomic.Int32
	for i := 0; i < 20; i++ {
		wg.Add(1)
		go func(idx int) {
			defer wg.Done()
			resp := doReqBearer(t, http.MethodPost, tsHard.URL+"/v1/transfers", fmt.Sprintf("int-conc-%d", idx), tokA, nil, map[string]any{
				"from_wallet_id": wA.ID, "to_wallet_id": wB.ID, "amount": 100, "currency": "FCRED", "reference_id": fmt.Sprintf("c-%d", idx),
			})
			_ = resp.Body.Close()
			if resp.StatusCode == http.StatusCreated {
				concOK.Add(1)
			}
		}(i)
	}
	wg.Wait()
	if concOK.Load() != 20 {
		t.Fatalf("concurrent transfers ok=%d want=20", concOK.Load())
	}

	// Reservas: RolePlayer NÃO pode autoliberar nem autocapturar; somente RoleService/RoleAdmin liquida (AUDIT-A-CRIT-006)
	rRes1 := doReqBearer(t, http.MethodPost, tsHard.URL+"/v1/reservations", "int-res-1", tokA, nil, map[string]any{
		"source_wallet_id": wA.ID, "destination_wallet_id": wB.ID, "amount": 400, "currency": "FCRED", "reference_id": "res-cap",
	})
	var resv1 ledger.ReservationDTO
	_ = json.NewDecoder(rRes1.Body).Decode(&resv1)
	_ = rRes1.Body.Close()
	assertStatusAndCode(t, doReqBearer(t, http.MethodPost, tsHard.URL+"/v1/reservations/"+resv1.ID.String()+"/capture", "int-cap-player-deny", tokA, nil, map[string]any{"amount": 1}), http.StatusForbidden, "forbidden")
	tokAForgedScope, _ := auth.SignHS256(secret, auth.Claims{Issuer: auth.DefaultIssuer, Subject: "int-a", Audience: auth.AudienceFinancialCore, Role: auth.RolePlayer, TokenID: "jti-int-a-forged", IssuedAt: now.Unix(), ExpiresAt: now.Add(5 * time.Minute).Unix(), Scopes: []string{auth.ScopeReservationCapture, auth.ScopeReservationRelease}})
	assertStatusAndCode(t, doReqBearer(t, http.MethodPost, tsHard.URL+"/v1/reservations/"+resv1.ID.String()+"/capture", "int-cap-player-forged-deny", tokAForgedScope, nil, map[string]any{"amount": 1}), http.StatusForbidden, "forbidden")
	assertStatusAndCode(t, doReqWithKey(t, http.MethodPost, tsHard.URL+"/v1/reservations/"+resv1.ID.String()+"/capture", "int-cap-1", "client-key-int", map[string]any{"amount": 250}), http.StatusOK, "")

	rRes2 := doReqBearer(t, http.MethodPost, tsHard.URL+"/v1/reservations", "int-res-2", tokA, nil, map[string]any{
		"source_wallet_id": wA.ID, "destination_wallet_id": wB.ID, "amount": 300, "currency": "FCRED", "reference_id": "res-rel",
	})
	var resv2 ledger.ReservationDTO
	_ = json.NewDecoder(rRes2.Body).Decode(&resv2)
	_ = rRes2.Body.Close()
	assertStatusAndCode(t, doReqBearer(t, http.MethodPost, tsHard.URL+"/v1/reservations/"+resv2.ID.String()+"/release", "int-rel-player-deny", tokA, nil, map[string]any{"reason": "self-abort"}), http.StatusForbidden, "forbidden")
	assertStatusAndCode(t, doReqBearer(t, http.MethodPost, tsHard.URL+"/v1/reservations/"+resv2.ID.String()+"/release", "int-rel-player-forged-deny", tokAForgedScope, nil, map[string]any{"reason": "self-abort"}), http.StatusForbidden, "forbidden")
	assertStatusAndCode(t, doReqWithKey(t, http.MethodPost, tsHard.URL+"/v1/reservations/"+resv2.ID.String()+"/release", "int-rel-1", "client-key-int", map[string]any{"reason": "cancel"}), http.StatusOK, "")

	rRes3 := doReqBearer(t, http.MethodPost, tsHard.URL+"/v1/reservations", "int-res-3", tokA, nil, map[string]any{
		"source_wallet_id": wA.ID, "destination_wallet_id": wB.ID, "amount": 200, "currency": "FCRED", "reference_id": "res-exp", "ttl_seconds": 1,
	})
	if rRes3.StatusCode != http.StatusCreated {
		t.Fatalf("short ttl reserve status=%d", rRes3.StatusCode)
	}
	_ = rRes3.Body.Close()
	time.Sleep(1150 * time.Millisecond)
	assertStatusAndCode(t, doReqWithKey(t, http.MethodPost, tsHard.URL+"/v1/reservations/expire?limit=50", "", "admin-key-int", nil), http.StatusOK, "")

	// Reversão + bloqueio de dupla reversão
	assertStatusAndCode(t, doReqWithKey(t, http.MethodPost, tsHard.URL+"/v1/transactions/"+tx1.ID.String()+"/reverse", "int-rev-1", "admin-key-int", map[string]any{"reason": "audit"}), http.StatusCreated, "")
	assertStatusAndCode(t, doReqWithKey(t, http.MethodPost, tsHard.URL+"/v1/transactions/"+tx1.ID.String()+"/reverse", "int-rev-2", "admin-key-int", map[string]any{"reason": "dup"}), http.StatusConflict, "state_conflict")

	// Falha simulada pré-commit -> rollback limpo + reconciliação PASSED
	hardSvc.SetPreCommitHook(func(context.Context, string) error { return errors.New("injected pre-commit failure") })
	_, failErr := hardSvc.Transfer(ctx, ledger.TransferRequest{
		FromWalletID: wA.ID, ToWalletID: wB.ID, Amount: 100, Currency: "FCRED", ReferenceID: "hook", IdempotencyKey: "int-hook-1", Actor: ledger.Actor{Type: auth.RolePlayer, ID: "int-a"},
	})
	if failErr == nil {
		t.Fatal("expected pre-commit hook failure")
	}
	hardSvc.SetPreCommitHook(nil)
	rep, err := hardSvc.RunReconciliation(ctx, ledger.Actor{Type: auth.RoleReconciler, ID: "rec-int"})
	if err != nil || rep.Status != "PASSED" || rep.DiscrepancyCount != 0 {
		t.Fatalf("reconciliation failed: rep=%+v err=%v", rep, err)
	}

	// 2. Comparativo Baseline vs Hardened (N=120 transferências HTTP reais)
	baseSvc := ledger.NewService(env.Pool, nil, tel)
	tsBase := httptest.NewServer(api.NewServer(baseSvc, env.Pool, nil, tel, nil, api.AuthConfig{ClientAPIKey: "base-client", AdminAPIKey: "base-admin"}).Handler())
	t.Cleanup(tsBase.Close)
	wBaseA := decodeWallet(t, doReqWithKey(t, http.MethodPost, tsBase.URL+"/v1/wallets", "base-cw-a", "base-client", map[string]any{"owner_id": "base-a", "currency": "FCRED"}), http.StatusCreated)
	wBaseB := decodeWallet(t, doReqWithKey(t, http.MethodPost, tsBase.URL+"/v1/wallets", "base-cw-b", "base-client", map[string]any{"owner_id": "base-b", "currency": "FCRED"}), http.StatusCreated)
	assertStatusAndCode(t, doReqWithKey(t, http.MethodPost, tsBase.URL+"/v1/grants", "base-gr-a", "base-admin", map[string]any{"wallet_id": wBaseA.ID, "amount": 50000, "reference_id": "seed"}), http.StatusCreated, "")

	const opsN = 120
	baseP50, baseP95, baseOPS := benchHTTPTransfers(t, tsBase.URL, "", "base-client", wBaseA.ID.String(), wBaseB.ID.String(), "base", opsN)
	hardP50, hardP95, hardOPS := benchHTTPTransfers(t, tsHard.URL, tokA, "", wA.ID.String(), wB.ID.String(), "hard", opsN)
	t.Logf("PERF_COMPARISON N=%d baseline_p50=%v baseline_p95=%v baseline_ops_s=%.1f hardened_p50=%v hardened_p95=%v hardened_ops_s=%.1f",
		opsN, baseP50, baseP95, baseOPS, hardP50, hardP95, hardOPS)
}

func decodeWallet(t *testing.T, resp *http.Response, want int) ledger.WalletDTO {
	t.Helper()
	defer func() { _ = resp.Body.Close() }()
	if resp.StatusCode != want {
		t.Fatalf("wallet status=%d want=%d", resp.StatusCode, want)
	}
	var w ledger.WalletDTO
	_ = json.NewDecoder(resp.Body).Decode(&w)
	return w
}

func benchHTTPTransfers(t *testing.T, baseURL, bearer, apiKey, fromID, toID, prefix string, n int) (time.Duration, time.Duration, float64) {
	t.Helper()
	lats := make([]time.Duration, 0, n)
	startAll := time.Now()
	for i := 0; i < n; i++ {
		body := map[string]any{"from_wallet_id": fromID, "to_wallet_id": toID, "amount": 10, "currency": "FCRED", "reference_id": fmt.Sprintf("%s-%d", prefix, i)}
		t0 := time.Now()
		var resp *http.Response
		if bearer != "" {
			resp = doReqBearer(t, http.MethodPost, baseURL+"/v1/transfers", fmt.Sprintf("%s-k-%d", prefix, i), bearer, nil, body)
		} else {
			resp = doReqWithKey(t, http.MethodPost, baseURL+"/v1/transfers", fmt.Sprintf("%s-k-%d", prefix, i), apiKey, body)
		}
		lats = append(lats, time.Since(t0))
		if resp.StatusCode != http.StatusCreated {
			_ = resp.Body.Close()
			t.Fatalf("%s bench op %d status=%d", prefix, i, resp.StatusCode)
		}
		_ = resp.Body.Close()
	}
	total := time.Since(startAll)
	sort.Slice(lats, func(i, j int) bool { return lats[i] < lats[j] })
	return lats[n/2], lats[(n*95)/100], float64(n) / total.Seconds()
}
