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

	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		mu.Lock()
		defer mu.Unlock()

		w.Header().Set("Content-Type", "application/json")
		switch {
		case r.Method == http.MethodGet && r.URL.Path == "/v1/wallets/by-owner/player-1":
			_ = json.NewEncoder(w).Encode(map[string]any{
				"id": "w-player-1", "owner_id": "player-1", "currency": "FCRED",
				"available_balance": avail, "reserved_balance": reserved,
			})
		case r.Method == http.MethodGet && r.URL.Path == "/v1/wallets/by-owner/system:house":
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
			_ = json.NewEncoder(w).Encode(map[string]any{"id": "res-123", "status": "PENDING"})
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

	adapter := wallet.NewMission01HTTPAdapter(srv.URL, srv.Client())
	ctx := context.Background()

	rec, err := adapter.Reserve(ctx, wallet.ReserveRequest{
		IdempotencyKey: "reserve:round-1",
		PlayerID:       "player-1",
		RoundID:        "round-1",
		Amount:         500,
	})
	if err != nil || rec.ReservationID != "res-123" {
		t.Fatalf("Reserve failed: rec=%+v err=%v", rec, err)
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
	if err == nil {
		t.Fatal("expected transient error on first Settle transfer")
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

	snap, err := adapter.Balance(ctx, "player-1")
	if err != nil {
		t.Fatal(err)
	}
	if snap.Available != 5480 || snap.Reserved != 0 || snap.Currency != "FCRED" {
		t.Fatalf("unexpected final balance snapshot: %+v", snap)
	}
	if errors.Is(err, wallet.ErrRemoteConflict) {
		t.Fatal("unexpected conflict")
	}
}

func TestRegression_AUD005_HTTPAdapterValidationNoRedirectAndEmptyBody(t *testing.T) {
	// Servidor que tenta redirecionar ou devolve 200 vazio
	srv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if strings.Contains(r.URL.Path, "redirect") {
			http.Redirect(w, r, "https://attacker.example/steal", http.StatusFound)
			return
		}
		if r.URL.Path == "/v1/wallets/by-owner/p-empty" {
			w.WriteHeader(http.StatusOK)
			return
		}
		w.WriteHeader(http.StatusOK)
		_ = json.NewEncoder(w).Encode(map[string]any{"id": "", "owner_id": "p-bad"})
	}))
	defer srv.Close()

	adapter := wallet.NewMission01HTTPAdapter(srv.URL, srv.Client())
	ctx := context.Background()

	// 1. Validação de entradas antes de rede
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

	// 2. Resposta 200 vazia ou sem ID deve falhar
	if _, err := adapter.Balance(ctx, "p-empty"); !errors.Is(err, wallet.ErrRemoteInvalidResponse) {
		t.Fatalf("expected ErrRemoteInvalidResponse on empty body, got %v", err)
	}
	if _, err := adapter.Balance(ctx, "p-noid"); !errors.Is(err, wallet.ErrRemoteInvalidResponse) {
		t.Fatalf("expected ErrRemoteInvalidResponse on missing wallet id, got %v", err)
	}

	// 3. Não seguir redirect (302 deve retornar erro http 302 em vez de seguir para URL externa)
	redirAdapter := wallet.NewMission01HTTPAdapter(srv.URL+"/redirect", nil)
	if _, err := redirAdapter.Balance(ctx, "p1"); err == nil || !strings.Contains(err.Error(), "http 302") {
		t.Fatalf("expected non-followed 302 error, got %v", err)
	}
}
