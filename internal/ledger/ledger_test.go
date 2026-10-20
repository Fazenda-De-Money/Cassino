package ledger_test

import (
	"errors"
	"testing"

	"core-zero/internal/ledger"
)

func TestLedger_DoubleEntryAndIdempotency(t *testing.T) {
	l := ledger.New()
	if _, _, err := l.GrantCredits("mint-house", ledger.SystemHouseAccount, "init-house", 100_000); err != nil {
		t.Fatal(err)
	}
	if _, _, err := l.GrantCredits("mint-p1", ledger.PlayerAvailableAccount("p1"), "init-p1", 10_000); err != nil {
		t.Fatal(err)
	}

	resID, replayed, err := l.Reserve("res:r1", "p1", "r1", 500)
	if err != nil || replayed {
		t.Fatalf("unexpected reserve result: replayed=%v err=%v", replayed, err)
	}
	// Replay idêntico não deve debitar de novo
	resID2, replayed2, err := l.Reserve("res:r1", "p1", "r1", 500)
	if err != nil || !replayed2 || resID2 != resID {
		t.Fatalf("expected idempotent replay, got id=%s replayed=%v err=%v", resID2, replayed2, err)
	}
	// Conflito de idempotência deve falhar
	if _, _, err := l.Reserve("res:r1", "p1", "r1", 600); !errors.Is(err, ledger.ErrIdempotencyConflict) {
		t.Fatalf("expected ErrIdempotencyConflict, got %v", err)
	}

	avail, reserved := l.Balance("p1")
	if avail != 9_500 || reserved != 500 {
		t.Fatalf("unexpected balances: avail=%d reserved=%d", avail, reserved)
	}

	if _, _, err := l.Settle("settle:r1", resID, "p1", "r1", 500, 1_000); err != nil {
		t.Fatal(err)
	}
	// Replay de liquidação não duplica pagamento
	if _, replayed, err := l.Settle("settle:r1", resID, "p1", "r1", 500, 1_000); err != nil || !replayed {
		t.Fatalf("expected settle replay, got replayed=%v err=%v", replayed, err)
	}
	// Cancelar após settled deve falhar
	if _, err := l.CancelReserve("cancel:r1", resID, "p1", "r1"); !errors.Is(err, ledger.ErrReservationNotActive) {
		t.Fatalf("expected ErrReservationNotActive, got %v", err)
	}

	avail, reserved = l.Balance("p1")
	if avail != 10_500 || reserved != 0 {
		t.Fatalf("unexpected final balances: avail=%d reserved=%d", avail, reserved)
	}
	if err := l.VerifyDoubleEntryInvariant(); err != nil {
		t.Fatal(err)
	}
}

func TestRegression_AUD001_ReservationOverwriteAndCrossPlayerTheft(t *testing.T) {
	l := ledger.New()
	_, _, _ = l.GrantCredits("mh", ledger.SystemHouseAccount, "init", 100_000)
	_, _, _ = l.GrantCredits("mp1", ledger.PlayerAvailableAccount("p1"), "init", 5_000)
	_, _, _ = l.GrantCredits("mp2", ledger.PlayerAvailableAccount("p2"), "init", 5_000)

	// 1. Reserva legítima para p1
	resID, _, err := l.Reserve("res:r1:k1", "p1", "r1", 500)
	if err != nil {
		t.Fatal(err)
	}

	// 2. Segunda reserva com outra idempotencyKey para o MESMO round_id deve falhar sem prender fundos
	if _, _, err := l.Reserve("res:r1:k2", "p1", "r1", 500); !errors.Is(err, ledger.ErrReservationAlreadyExists) {
		t.Fatalf("expected ErrReservationAlreadyExists, got %v", err)
	}
	avail1, res1 := l.Balance("p1")
	if avail1 != 4_500 || res1 != 500 {
		t.Fatalf("duplicate reserve mutated balance: avail=%d res=%d", avail1, res1)
	}

	// 3. Jogador p2 tentando liquidar ou cancelar a reserva de p1 deve falhar
	if _, _, err := l.Settle("settle:hijack", resID, "p2", "r1", 500, 1_000); !errors.Is(err, ledger.ErrReservationOwnerMismatch) {
		t.Fatalf("expected ErrReservationOwnerMismatch on cross-player Settle, got %v", err)
	}
	if _, err := l.CancelReserve("cancel:hijack", resID, "p2", "r1"); !errors.Is(err, ledger.ErrReservationOwnerMismatch) {
		t.Fatalf("expected ErrReservationOwnerMismatch on cross-player CancelReserve, got %v", err)
	}
	if _, _, err := l.Settle("settle:wrong-round", resID, "p1", "r2", 500, 1_000); !errors.Is(err, ledger.ErrReservationOwnerMismatch) {
		t.Fatalf("expected ErrReservationOwnerMismatch on wrong roundID, got %v", err)
	}

	// 4. Conta system:* não pode ser usada como playerID
	if _, _, err := l.Reserve("res:sys", "system:house", "r-sys", 100); !errors.Is(err, ledger.ErrInvalidOwner) {
		t.Fatalf("expected ErrInvalidOwner for system:house, got %v", err)
	}

	// 5. IdempotencyKey vazia deve falhar mesmo em Settle/CancelReserve
	if _, _, err := l.Settle("", resID, "p1", "r1", 500, 0); !errors.Is(err, ledger.ErrIdempotencyRequired) {
		t.Fatalf("expected ErrIdempotencyRequired on empty Settle key, got %v", err)
	}
	if _, err := l.CancelReserve("", resID, "p1", "r1"); !errors.Is(err, ledger.ErrIdempotencyRequired) {
		t.Fatalf("expected ErrIdempotencyRequired on empty CancelReserve key, got %v", err)
	}

	// Reserva legítima permanece liquidável pelo dono correto
	if _, _, err := l.Settle("settle:ok", resID, "p1", "r1", 500, 0); err != nil {
		t.Fatalf("expected valid settle to succeed after rejected hijack, got %v", err)
	}

	if err := l.VerifyDoubleEntryInvariant(); err != nil {
		t.Fatal(err)
	}
}

func BenchmarkLedger_ReserveAndSettle(b *testing.B) {
	l := ledger.New()
	_, _, _ = l.GrantCredits("mint-house", ledger.SystemHouseAccount, "init-house", 1_000_000_000)
	_, _, _ = l.GrantCredits("mint-p1", ledger.PlayerAvailableAccount("p1"), "init-p1", 1_000_000_000)
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		id := string(rune('a'+(i%26))) + "_" + string(rune('0'+(i%10))) + "_" + itoa(i)
		resID, _, err := l.Reserve("res:"+id, "p1", id, 100)
		if err != nil {
			b.Fatal(err)
		}
		if _, _, err := l.Settle("set:"+id, resID, "p1", id, 100, 200); err != nil {
			b.Fatal(err)
		}
	}
}

func itoa(n int) string {
	if n == 0 {
		return "0"
	}
	var buf [20]byte
	i := len(buf)
	for n > 0 {
		i--
		buf[i] = byte('0' + n%10)
		n /= 10
	}
	return string(buf[i:])
}
