package api_test

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/core-zero/financial-core/internal/api"
	"github.com/core-zero/financial-core/internal/auth"
	"github.com/core-zero/financial-core/internal/ledger"
	"github.com/core-zero/financial-core/internal/telemetry"
	"github.com/core-zero/financial-core/internal/testutil"
)

const testPAMSecret = "core-zero-test-pam-hs256-secret-32b"

func setupBOLATestServer(t *testing.T) (*ledger.Service, *httptest.Server) {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
	t.Cleanup(cancel)

	env, err := testutil.StartEnv(ctx, 16)
	if err != nil {
		t.Fatalf("StartEnv failed: %v", err)
	}
	t.Cleanup(env.Close)

	tel, err := telemetry.New("core-zero-bola-test", env.Pool)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = tel.Shutdown(context.Background()) })

	svc := ledger.NewService(env.Pool, nil, tel)
	if err := svc.SeedSystemAccounts(ctx); err != nil {
		t.Fatal(err)
	}

	srv := api.NewServer(svc, env.Pool, nil, tel, nil, api.AuthConfig{
		ClientAPIKey:  "test-client-key",
		AdminAPIKey:   "test-admin-key",
		TokenSecret:   testPAMSecret,
		TokenIssuer:   auth.DefaultIssuer,
		TokenAudience: auth.DefaultAudience,
	})
	ts := httptest.NewServer(srv.Handler())
	t.Cleanup(ts.Close)
	return svc, ts
}

func signTestJWT(t *testing.T, sub, role string) string {
	t.Helper()
	now := time.Now().UTC()
	tok, err := auth.SignHS256(testPAMSecret, auth.Claims{
		Issuer:    auth.DefaultIssuer,
		Subject:   sub,
		Audience:  auth.DefaultAudience,
		Role:      role,
		TokenID:   "jti-" + sub,
		IssuedAt:  now.Unix(),
		ExpiresAt: now.Add(5 * time.Minute).Unix(),
	})
	if err != nil {
		t.Fatalf("SignHS256: %v", err)
	}
	return tok
}

func doReqBearer(t *testing.T, method, url, idemKey, bearer string, extraHeaders map[string]string, body any) *http.Response {
	t.Helper()
	var buf bytes.Buffer
	if body != nil {
		if err := json.NewEncoder(&buf).Encode(body); err != nil {
			t.Fatal(err)
		}
	}
	req, err := http.NewRequest(method, url, &buf)
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Content-Type", "application/json")
	if idemKey != "" {
		req.Header.Set("Idempotency-Key", idemKey)
	}
	if bearer != "" {
		req.Header.Set("Authorization", "Bearer "+bearer)
	}
	for k, v := range extraHeaders {
		req.Header.Set(k, v)
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	return resp
}

func TestBOLA_IDOR_And_PAM_Token_Enforcement(t *testing.T) {
	svc, ts := setupBOLATestServer(t)

	tokA := signTestJWT(t, "player-a", auth.RolePlayer)
	tokB := signTestJWT(t, "player-b", auth.RolePlayer)
	tokC := signTestJWT(t, "player-c", auth.RolePlayer)

	// Criar carteiras proprias e conceder saldo via Admin
	rA := doReqBearer(t, http.MethodPost, ts.URL+"/v1/wallets", "bola-cw-a", tokA, nil, map[string]any{"owner_id": "player-a", "currency": "FCRED"})
	if rA.StatusCode != http.StatusCreated {
		t.Fatalf("create wallet A expected 201, got %d", rA.StatusCode)
	}
	var wA ledger.WalletDTO
	_ = json.NewDecoder(rA.Body).Decode(&wA)
	_ = rA.Body.Close()

	rB := doReqBearer(t, http.MethodPost, ts.URL+"/v1/wallets", "bola-cw-b", tokB, nil, map[string]any{"owner_id": "player-b", "currency": "FCRED"})
	if rB.StatusCode != http.StatusCreated {
		t.Fatalf("create wallet B expected 201, got %d", rB.StatusCode)
	}
	var wB ledger.WalletDTO
	_ = json.NewDecoder(rB.Body).Decode(&wB)
	_ = rB.Body.Close()

	rGrant := doReqWithKey(t, http.MethodPost, ts.URL+"/v1/grants", "bola-grant-a", "test-admin-key", map[string]any{
		"wallet_id": wA.ID, "amount": 5000, "reference_id": "bola-seed-a",
	})
	if rGrant.StatusCode != http.StatusCreated {
		t.Fatalf("grant A expected 201, got %d", rGrant.StatusCode)
	}
	_ = rGrant.Body.Close()

	// Player A -> Player B transferencia valida (201) + header X-Actor-ID spoofing ignorado na auditoria
	rTx := doReqBearer(t, http.MethodPost, ts.URL+"/v1/transfers", "bola-tx-ab-1", tokA, map[string]string{
		"X-Actor-ID": "spoofed-admin",
	}, map[string]any{
		"from_wallet_id": wA.ID, "to_wallet_id": wB.ID, "amount": 1000, "currency": "FCRED", "reference_id": "bola-ref-1",
	})
	if rTx.StatusCode != http.StatusCreated {
		t.Fatalf("valid A->B transfer expected 201, got %d", rTx.StatusCode)
	}
	var txAB ledger.TransactionDTO
	_ = json.NewDecoder(rTx.Body).Decode(&txAB)
	_ = rTx.Body.Close()

	// Auditoria deve registrar sub do JWT ("player-a"), nunca "spoofed-admin"
	audits, err := svc.ListAuditEvents(context.Background(), txAB.ID.String(), 10)
	if err != nil || len(audits) == 0 {
		t.Fatalf("expected audit events for tx, err=%v len=%d", err, len(audits))
	}
	if audits[0].ActorType != auth.RolePlayer || audits[0].ActorID != "player-a" {
		t.Fatalf("audit actor spoofing regression: got type=%q id=%q", audits[0].ActorType, audits[0].ActorID)
	}

	// Player A cria reserva propria -> Player B tenta capturar/liberar/ler -> 403
	rResv := doReqBearer(t, http.MethodPost, ts.URL+"/v1/reservations", "bola-resv-a-1", tokA, nil, map[string]any{
		"source_wallet_id": wA.ID, "destination_wallet_id": wB.ID, "amount": 500, "currency": "FCRED", "reference_id": "bola-resv-ref-1",
	})
	if rResv.StatusCode != http.StatusCreated {
		t.Fatalf("create reservation A expected 201, got %d", rResv.StatusCode)
	}
	var resvA ledger.ReservationDTO
	_ = json.NewDecoder(rResv.Body).Decode(&resvA)
	_ = rResv.Body.Close()

	// Matriz de tentativas cross-player BOLA/IDOR (todas devem retornar 403 Forbidden)
	crossAttempts := []struct {
		name    string
		method  string
		path    string
		idemKey string
		body    any
	}{
		{"get_wallet_A", http.MethodGet, "/v1/wallets/" + wA.ID.String(), "", nil},
		{"get_owner_A", http.MethodGet, "/v1/owners/player-a/wallet?currency=FCRED", "", nil},
		{"get_entries_A", http.MethodGet, "/v1/wallets/" + wA.ID.String() + "/entries", "", nil},
		{"create_wallet_as_A", http.MethodPost, "/v1/wallets", "bola-cw-forged", map[string]any{"owner_id": "player-a", "currency": "USD"}},
		{"transfer_from_A", http.MethodPost, "/v1/transfers", "bola-steal-tx", map[string]any{"from_wallet_id": wA.ID, "to_wallet_id": wB.ID, "amount": 100, "currency": "FCRED", "reference_id": "steal"}},
		{"replay_idem_transfer_from_A", http.MethodPost, "/v1/transfers", "bola-tx-ab-1", map[string]any{"from_wallet_id": wA.ID, "to_wallet_id": wB.ID, "amount": 1000, "currency": "FCRED", "reference_id": "bola-ref-1"}},
		{"reserve_from_A", http.MethodPost, "/v1/reservations", "bola-steal-resv", map[string]any{"source_wallet_id": wA.ID, "destination_wallet_id": wB.ID, "amount": 100, "currency": "FCRED", "reference_id": "steal-r"}},
		{"capture_resv_A", http.MethodPost, "/v1/reservations/" + resvA.ID.String() + "/capture", "bola-steal-cap", map[string]any{"amount": 100}},
		{"replay_capture_resv_A", http.MethodPost, "/v1/reservations/" + resvA.ID.String() + "/capture", "bola-resv-a-1", map[string]any{}},
		{"release_resv_A", http.MethodPost, "/v1/reservations/" + resvA.ID.String() + "/release", "bola-steal-rel", map[string]any{"reason": "steal"}},
		{"player_grant_admin_route", http.MethodPost, "/v1/grants", "bola-admin-grant", map[string]any{"wallet_id": wB.ID, "amount": 9999, "reference_id": "steal-g"}},
		{"player_reconcile_route", http.MethodPost, "/v1/reconciliations", "", nil},
		{"player_audit_route", http.MethodGet, "/v1/audit-events", "", nil},
		{"player_metrics_route", http.MethodGet, "/metrics", "", nil},
	}
	for _, tc := range crossAttempts {
		resp := doReqBearer(t, tc.method, ts.URL+tc.path, tc.idemKey, tokB, nil, tc.body)
		_ = resp.Body.Close()
		if resp.StatusCode != http.StatusForbidden {
			t.Fatalf("%s expected 403 Forbidden, got %d", tc.name, resp.StatusCode)
		}
	}

	// Player C (nao participante) tentando ler tx A->B e reserva A->B -> 403 Forbidden
	for _, p := range []string{"/v1/transactions/" + txAB.ID.String(), "/v1/reservations/" + resvA.ID.String()} {
		resp := doReqBearer(t, http.MethodGet, ts.URL+p, "", tokC, nil, nil)
		_ = resp.Body.Close()
		if resp.StatusCode != http.StatusForbidden {
			t.Fatalf("player-c GET %s expected 403 Forbidden, got %d", p, resp.StatusCode)
		}
	}

	// Player B (destinatario) pode consultar tx A->B -> 200 OK
	rBGetTx := doReqBearer(t, http.MethodGet, ts.URL+"/v1/transactions/"+txAB.ID.String(), "", tokB, nil, nil)
	_ = rBGetTx.Body.Close()
	if rBGetTx.StatusCode != http.StatusOK {
		t.Fatalf("participant player-b GET tx expected 200, got %d", rBGetTx.StatusCode)
	}

	// Token invalido / alg=none -> 401 Unauthorized
	rBadJWT := doReqBearer(t, http.MethodGet, ts.URL+"/v1/wallets/"+wA.ID.String(), "", "eyJhbGciOiJub25lIn0.e30.", nil, nil)
	_ = rBadJWT.Body.Close()
	if rBadJWT.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected 401 for alg=none JWT, got %d", rBadJWT.StatusCode)
	}
}
