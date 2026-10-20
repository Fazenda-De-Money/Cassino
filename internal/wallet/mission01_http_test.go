package wallet_test

import (
	"context"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"

	"core-zero/internal/ledger"
	"core-zero/internal/wallet"
)

func TestMission01HTTPAdapter_ContractAndIdempotentRetry(t *testing.T) {
	var mu sync.Mutex
	avail := int64(5000)
	reserved := int64(0)
	house := int64(100000)
	captured := false
	paidOut := false
	failNextTransfer := true
	const expectedKey = "fc-client-secret-test"

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		mu.Lock()
		defer mu.Unlock()

		w.Header().Set("Content-Type", "application/json")
		if r.URL.Path == "/readyz" {
			_ = json.NewEncoder(w).Encode(map[string]any{"status": "ready", "postgres": "up", "redis": "up"})
			return
		}
		if r.Header.Get("X-API-Key") != expectedKey {
			w.WriteHeader(http.StatusUnauthorized)
			_ = json.NewEncoder(w).Encode(map[string]any{"code": "unauthorized", "error": "invalid API key"})
			return
		}

		switch {
		case r.Method == http.MethodGet && r.URL.Path == "/v1/owners/player-1/wallet":
			_ = json.NewEncoder(w).Encode(map[string]any{
				"id": "w-player-1", "owner_id": "player-1", "currency": "FCRED",
				"available_balance": avail, "reserved_balance": reserved,
			})
		case r.Method == http.MethodGet && r.URL.Path == "/v1/owners/system:house/wallet":
			_ = json.NewEncoder(w).Encode(map[string]any{
				"id": "w-house", "owner_id": "system:house", "currency": "FCRED",
				"available_balance": house, "reserved_balance": 0,
			})
		case r.Method == http.MethodPost && r.URL.Path == "/v1/reservations":
			if r.Header.Get("Idempotency-Key") == "" {
				w.WriteHeader(http.StatusBadRequest)
				return
			}
			avail -= 500
			reserved += 500
			w.WriteHeader(http.StatusCreated)
			_ = json.NewEncoder(w).Encode(map[string]any{"id": "res-123", "status": "PENDING", "reference_id": "round-1", "amount": 500, "currency": "FCRED"})
		case r.Method == http.MethodGet && r.URL.Path == "/v1/reservations/res-123":
			st := "PENDING"
			if captured {
				st = "CAPTURED"
			}
			_ = json.NewEncoder(w).Encode(map[string]any{"id": "res-123", "status": st, "reference_id": "round-1", "amount": 500, "currency": "FCRED"})
		case r.Method == http.MethodPost && r.URL.Path == "/v1/reservations/res-123/capture":
			if captured {
				w.Header().Set("Idempotent-Replay", "true")
			} else {
				reserved -= 500
				house += 500
				captured = true
			}
			_ = json.NewEncoder(w).Encode(map[string]any{"id": "res-123", "status": "CAPTURED"})
		case r.Method == http.MethodPost && r.URL.Path == "/v1/transfers":
			if failNextTransfer {
				failNextTransfer = false
				w.WriteHeader(http.StatusServiceUnavailable)
				_ = json.NewEncoder(w).Encode(map[string]any{"code": "unavailable", "error": "transient error"})
				return
			}
			if paidOut {
				w.Header().Set("Idempotent-Replay", "true")
			} else {
				house -= 980
				avail += 980
				paidOut = true
			}
			w.WriteHeader(http.StatusCreated)
			_ = json.NewEncoder(w).Encode(map[string]any{"id": "tx-980"})
		case r.Method == http.MethodPost && strings.HasSuffix(r.URL.Path, "/release"):
			_ = json.NewEncoder(w).Encode(map[string]any{"id": "res-123", "status": "RELEASED"})
		default:
			w.WriteHeader(http.StatusNotFound)
		}
	}))
	defer srv.Close()

	adapter, err := wallet.NewMission01HTTPAdapterWithConfig(wallet.Mission01Config{
		BaseURL:       srv.URL,
		APIKey:        expectedKey,
		MaxGETRetries: 1,
		HTTPClient:    srv.Client(),
	})
	if err != nil {
		t.Fatal(err)
	}
	ctx := context.Background()

	if err := adapter.HealthCheck(ctx); err != nil {
		t.Fatalf("HealthCheck failed: %v", err)
	}

	rec, err := adapter.Reserve(ctx, wallet.ReserveRequest{
		IdempotencyKey: "reserve:round-1",
		PlayerID:       "player-1",
		RoundID:        "round-1",
		Amount:         500,
	})
	if err != nil || rec.ReservationID != "res-123" {
		t.Fatalf("Reserve failed: rec=%+v err=%v", rec, err)
	}

	resInfo, err := adapter.GetReservation(ctx, rec.ReservationID)
	if err != nil || resInfo.Status != wallet.ReservationPending {
		t.Fatalf("GetReservation failed: info=%+v err=%v", resInfo, err)
	}

	// 1ª tentativa de Settle falha após capture na transferência de payout
	_, err = adapter.Settle(ctx, wallet.SettleRequest{
		IdempotencyKey: "settle:round-1",
		ReservationID:  rec.ReservationID,
		PlayerID:       "player-1",
		RoundID:        "round-1",
		Stake:          500,
		Payout:         980,
	})
	if !errors.Is(err, wallet.ErrRemoteUnavailable) {
		t.Fatalf("expected ErrRemoteUnavailable on first Settle transfer, got %v", err)
	}

	// Retry idempotente do Settle faz replay do capture (sem duplicar débito!) e conclui payout
	rec2, err := adapter.Settle(ctx, wallet.SettleRequest{
		IdempotencyKey: "settle:round-1",
		ReservationID:  rec.ReservationID,
		PlayerID:       "player-1",
		RoundID:        "round-1",
		Stake:          500,
		Payout:         980,
	})
	if err != nil || rec2.OperationID != "tx-980" {
		t.Fatalf("Settle retry failed: rec=%+v err=%v", rec2, err)
	}

	resInfoAfter, err := adapter.GetReservation(ctx, rec.ReservationID)
	if err != nil || resInfoAfter.Status != wallet.ReservationCaptured {
		t.Fatalf("GetReservation after settle failed: info=%+v err=%v", resInfoAfter, err)
	}

	snap, err := adapter.Balance(ctx, "player-1")
	if err != nil {
		t.Fatal(err)
	}
	if snap.Available != 5480 || snap.Reserved != 0 || snap.Currency != "FCRED" {
		t.Fatalf("unexpected final balance snapshot: %+v", snap)
	}
}

func TestRegression_AUD005_HTTPAdapterValidationNoRedirectAndEmptyBody(t *testing.T) {
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.Contains(r.URL.Path, "redirect") {
			http.Redirect(w, r, "https://attacker.example/steal", http.StatusFound)
			return
		}
		if r.URL.Path == "/v1/owners/p-empty/wallet" {
			w.WriteHeader(http.StatusOK)
			return
		}
		if r.URL.Path == "/v1/owners/p-unauth/wallet" {
			w.WriteHeader(http.StatusUnauthorized)
			_ = json.NewEncoder(w).Encode(map[string]any{"code": "unauthorized", "error": "invalid key"})
			return
		}
		w.WriteHeader(http.StatusOK)
		_ = json.NewEncoder(w).Encode(map[string]any{"id": "", "owner_id": "p-bad"})
	}))
	defer srv.Close()

	adapter := wallet.NewMission01HTTPAdapter(srv.URL, srv.Client())
	ctx := context.Background()

	if _, err := adapter.Reserve(ctx, wallet.ReserveRequest{IdempotencyKey: "", PlayerID: "p1", RoundID: "r1", Amount: 100}); !errors.Is(err, wallet.ErrInvalidWalletRequest) {
		t.Fatalf("expected ErrInvalidWalletRequest for empty idemKey, got %v", err)
	}
	if _, err := adapter.Reserve(ctx, wallet.ReserveRequest{IdempotencyKey: "k1", PlayerID: "system:house", RoundID: "r1", Amount: 100}); !errors.Is(err, wallet.ErrInvalidWalletRequest) {
		t.Fatalf("expected ErrInvalidWalletRequest for system:house player, got %v", err)
	}
	if _, err := adapter.CancelReserve(ctx, wallet.CancelRequest{IdempotencyKey: "k1", PlayerID: "p1", ReservationID: ""}); !errors.Is(err, wallet.ErrReservationIDRequired) {
		t.Fatalf("expected ErrReservationIDRequired, got %v", err)
	}
	if _, err := adapter.Settle(ctx, wallet.SettleRequest{IdempotencyKey: "k1", PlayerID: "p1", RoundID: "r1", Stake: 100, ReservationID: ""}); !errors.Is(err, wallet.ErrReservationIDRequired) {
		t.Fatalf("expected ErrReservationIDRequired in Settle, got %v", err)
	}
	if _, err := adapter.Balance(ctx, "p-empty"); !errors.Is(err, wallet.ErrRemoteInvalidResponse) {
		t.Fatalf("expected ErrRemoteInvalidResponse on empty body, got %v", err)
	}
	if _, err := adapter.Balance(ctx, "p-unauth"); !errors.Is(err, wallet.ErrRemoteUnauthorized) {
		t.Fatalf("expected ErrRemoteUnauthorized on 401, got %v", err)
	}
	if _, err := adapter.Balance(ctx, "p-noid"); !errors.Is(err, wallet.ErrRemoteInvalidResponse) {
		t.Fatalf("expected ErrRemoteInvalidResponse on missing wallet id, got %v", err)
	}

	redirAdapter := wallet.NewMission01HTTPAdapter(srv.URL+"/redirect", nil)
	if _, err := redirAdapter.Balance(ctx, "p1"); err == nil || !strings.Contains(err.Error(), "http 302") {
		t.Fatalf("expected non-followed 302 error, got %v", err)
	}

	// Anti-SSRF: host externo deve ser rejeitado por padrão
	if _, err := wallet.NewMission01HTTPAdapterWithConfig(wallet.Mission01Config{BaseURL: "https://evil.example.com", APIKey: "k"}); !errors.Is(err, wallet.ErrNonLoopbackURL) {
		t.Fatalf("expected ErrNonLoopbackURL for external host, got %v", err)
	}

	// Política de fonte única: ModeFinancialCore sem URL/APIKey nunca cai para memória
	if _, err := wallet.BuildRuntimeAdapter(wallet.ModeFinancialCore, wallet.Mission01Config{BaseURL: srv.URL}, ledger.New()); !errors.Is(err, wallet.ErrFallbackForbidden) {
		t.Fatalf("expected ErrFallbackForbidden when APIKey missing, got %v", err)
	}
}
