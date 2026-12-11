package api_test

import (
	"context"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"

	"github.com/core-zero/financial-core/internal/api"
	"github.com/core-zero/financial-core/internal/cache"
	"github.com/core-zero/financial-core/internal/domain"
	"github.com/core-zero/financial-core/internal/ledger"
	"github.com/core-zero/financial-core/internal/telemetry"
	"github.com/core-zero/financial-core/internal/testutil"
	"github.com/google/uuid"
)

func TestServiceAuth_PayoutLeastPrivilege(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
	t.Cleanup(cancel)

	env, err := testutil.StartEnv(ctx, 16)
	if err != nil {
		t.Fatalf("StartEnv: %v", err)
	}
	t.Cleanup(env.Close)

	tel, err := telemetry.New("core-zero-auth-neg", env.Pool)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = tel.Shutdown(context.Background()) })

	var cc *cache.Client
	if env.RedisAddr != "" {
		cc = cache.New(env.RedisAddr, 5*time.Minute)
		t.Cleanup(func() { _ = cc.Close() })
	}

	svc := ledger.NewService(env.Pool, cc, tel)
	if err := svc.SeedSystemAccounts(ctx); err != nil {
		t.Fatal(err)
	}
	authCfg := api.AuthConfig{
		ClientAPIKey: "test-client-key",
		PayoutAPIKey: "test-payout-key",
		AdminAPIKey:  "test-admin-key",
	}
	srv := api.NewServer(svc, env.Pool, cc, tel, nil, authCfg)
	ts := httptest.NewServer(srv.Handler())
	t.Cleanup(ts.Close)

	// Cria dois jogadores e garante saldo na house usando admin key.
	p1Res, err := svc.CreateWallet(ctx, ledger.CreateWalletRequest{OwnerID: "auth-neg-p1", IdempotencyKey: "cw-an-p1", Actor: ledger.Actor{Type: "service", ID: "test-suite"}})
	if err != nil {
		t.Fatal(err)
	}
	p2Res, err := svc.CreateWallet(ctx, ledger.CreateWalletRequest{OwnerID: "auth-neg-p2", IdempotencyKey: "cw-an-p2", Actor: ledger.Actor{Type: "service", ID: "test-suite"}})
	if err != nil {
		t.Fatal(err)
	}
	if _, err := svc.GrantCredits(ctx, ledger.GrantCreditsRequest{
		WalletID: p1Res.Value.ID, Amount: 1000, ReferenceID: "seed-p1", IdempotencyKey: "gr-an-p1",
		Actor: ledger.Actor{Type: "service", ID: "test-suite"},
	}); err != nil {
		t.Fatal(err)
	}
	house, err := svc.GetWalletByOwner(ctx, ledger.SystemHouseOwnerID, domain.DefaultCurrency)
	if err != nil {
		t.Fatal(err)
	}
	mint, err := svc.GetWalletByOwner(ctx, ledger.SystemMintOwnerID, domain.DefaultCurrency)
	if err != nil {
		t.Fatal(err)
	}
	if _, err := svc.GrantCredits(ctx, ledger.GrantCreditsRequest{
		WalletID: house.ID, Amount: 5000, ReferenceID: "seed-house", IdempotencyKey: "gr-an-house",
		Actor: ledger.Actor{Type: "service", ID: "test-suite"},
	}); err != nil {
		t.Fatal(err)
	}

	// 1. PayoutAPIKey PODE fazer POST /v1/transfers de system:house -> PLAYER (201).
	okResp := doReqWithKey(t, http.MethodPost, ts.URL+"/v1/transfers", "k-payout-ok", "test-payout-key", map[string]any{
		"from_wallet_id": house.ID,
		"to_wallet_id":   p1Res.Value.ID,
		"amount":         250,
		"reference_id":   "settle:r1:payout",
	})
	_ = okResp.Body.Close()
	if okResp.StatusCode != http.StatusCreated {
		t.Fatalf("expected 201 for payout house->player, got %d", okResp.StatusCode)
	}

	// 2. PayoutAPIKey NAO PODE debitar player->player nem creditar conta system (403).
	for _, tc := range []struct {
		name string
		from uuid.UUID
		to   uuid.UUID
	}{
		{"player_to_player", p1Res.Value.ID, p2Res.Value.ID},
		{"player_to_house", p1Res.Value.ID, house.ID},
		{"house_to_mint", house.ID, mint.ID},
	} {
		resp := doReqWithKey(t, http.MethodPost, ts.URL+"/v1/transfers", "k-neg-"+tc.name, "test-payout-key", map[string]any{
			"from_wallet_id": tc.from, "to_wallet_id": tc.to, "amount": 10, "reference_id": "neg-" + tc.name,
		})
		_ = resp.Body.Close()
		if resp.StatusCode != http.StatusForbidden {
			t.Fatalf("%s: expected 403 Forbidden, got %d", tc.name, resp.StatusCode)
		}
	}

	// 3. PayoutAPIKey retorna 403 em TODAS as outras rotas (leitura, wallet, reserva, admin, metrics).
	forbiddenRoutes := []struct {
		method string
		path   string
		body   any
	}{
		{http.MethodPost, "/v1/wallets", map[string]any{"owner_id": "x"}},
		{http.MethodGet, "/v1/wallets/" + p1Res.Value.ID.String(), nil},
		{http.MethodGet, "/v1/owners/auth-neg-p1/wallet", nil},
		{http.MethodGet, "/v1/wallets/" + p1Res.Value.ID.String() + "/entries", nil},
		{http.MethodPost, "/v1/reservations", map[string]any{"source_wallet_id": p1Res.Value.ID, "destination_wallet_id": house.ID, "amount": 10, "reference_id": "r"}},
		{http.MethodPost, "/v1/grants", map[string]any{"wallet_id": p1Res.Value.ID, "amount": 10, "reference_id": "g"}},
		{http.MethodPost, "/v1/reconciliations", nil},
		{http.MethodGet, "/v1/audit-events", nil},
		{http.MethodGet, "/v1/outbox-events", nil},
		{http.MethodGet, "/metrics", nil},
	}
	for _, r := range forbiddenRoutes {
		resp := doReqWithKey(t, r.method, ts.URL+r.path, "k-route-"+r.path, "test-payout-key", r.body)
		_ = resp.Body.Close()
		if resp.StatusCode != http.StatusForbidden {
			t.Fatalf("route %s %s: expected 403 for payout key, got %d", r.method, r.path, resp.StatusCode)
		}
	}

	// 4. ClientAPIKey NÃO pode debitar system:house (403), AdminAPIKey continua compatível (201).
	clientHouse := doReqWithKey(t, http.MethodPost, ts.URL+"/v1/transfers", "k-cl-house", "test-client-key", map[string]any{
		"from_wallet_id": house.ID, "to_wallet_id": p1Res.Value.ID, "amount": 10, "reference_id": "cl-house",
	})
	_ = clientHouse.Body.Close()
	if clientHouse.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 for client key debiting house, got %d", clientHouse.StatusCode)
	}

	adminHouse := doReqWithKey(t, http.MethodPost, ts.URL+"/v1/transfers", "k-adm-house", "test-admin-key", map[string]any{
		"from_wallet_id": house.ID, "to_wallet_id": p2Res.Value.ID, "amount": 50, "reference_id": "adm-house",
	})
	_ = adminHouse.Body.Close()
	if adminHouse.StatusCode != http.StatusCreated {
		t.Fatalf("expected 201 for backward-compatible admin payout, got %d", adminHouse.StatusCode)
	}
}
