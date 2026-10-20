package wallet_test

import (
	"bytes"
	"encoding/json"
	"testing"

	"core-zero/internal/wallet"
)

func TestOpenAPIContracts_StrictSerializationAndStatuses(t *testing.T) {
	// Valida que ReserveRequestBody e TransferRequestBody não emitem campos desconhecidos
	// (OpenAPI define additionalProperties: false)
	reserveRaw, err := json.Marshal(wallet.FinancialCoreReserveBody{
		SourceWalletID:      "00000000-0000-0000-0000-000000000001",
		DestinationWalletID: "00000000-0000-0000-0000-000000000002",
		Amount:              500,
		Currency:            "FCRED",
		ReferenceID:         "round-1",
		TTLSeconds:          300,
	})
	if err != nil {
		t.Fatal(err)
	}
	var reserveMap map[string]any
	if err := json.Unmarshal(reserveRaw, &reserveMap); err != nil {
		t.Fatal(err)
	}
	allowedReserve := map[string]bool{
		"source_wallet_id": true, "destination_wallet_id": true,
		"amount": true, "currency": true, "reference_id": true, "ttl_seconds": true, "metadata": true,
	}
	for k := range reserveMap {
		if !allowedReserve[k] {
			t.Fatalf("unexpected field in FinancialCoreReserveBody: %q", k)
		}
	}

	// Valida decode estrito de ReservationDTO com todos os status do enum OpenAPI
	for _, st := range []wallet.ReservationStatus{
		wallet.ReservationPending,
		wallet.ReservationCaptured,
		wallet.ReservationReleased,
		wallet.ReservationExpired,
	} {
		payload := []byte(`{"id":"res-1","source_wallet_id":"w1","destination_wallet_id":"w2","amount":500,"captured_amount":0,"currency":"FCRED","status":"` + string(st) + `","reference_id":"r1","idempotency_key":"k1","expires_at":"2026-12-03T18:00:00Z"}`)
		var dto wallet.FinancialCoreReservationDTO
		dec := json.NewDecoder(bytes.NewReader(payload))
		dec.DisallowUnknownFields()
		if err := dec.Decode(&dto); err != nil {
			t.Fatalf("status %s decode failed: %v", st, err)
		}
		if dto.Status != st {
			t.Fatalf("status mismatch: got %s want %s", dto.Status, st)
		}
	}
}
