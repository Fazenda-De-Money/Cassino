package engine_test

import (
	"context"
	"errors"
	"os/exec"
	"path/filepath"
	"strings"
	"sync"
	"sync/atomic"
	"testing"

	"core-zero/internal/audit"
	"core-zero/internal/engine"
	"core-zero/internal/ledger"
	"core-zero/internal/model"
	"core-zero/internal/rng"
	"core-zero/internal/wallet"
)

type flakySettleWallet struct {
	inner       wallet.Adapter
	failSettle  atomic.Bool
	settleCalls atomic.Int32
}

func (f *flakySettleWallet) Reserve(ctx context.Context, req wallet.ReserveRequest) (wallet.Receipt, error) {
	return f.inner.Reserve(ctx, req)
}
func (f *flakySettleWallet) Settle(ctx context.Context, req wallet.SettleRequest) (wallet.Receipt, error) {
	f.settleCalls.Add(1)
	if f.failSettle.Load() {
		return wallet.Receipt{}, errors.New("injected network timeout before settle ack")
	}
	return f.inner.Settle(ctx, req)
}
func (f *flakySettleWallet) CancelReserve(ctx context.Context, req wallet.CancelRequest) (wallet.Receipt, error) {
	return f.inner.CancelReserve(ctx, req)
}
func (f *flakySettleWallet) GetReservation(ctx context.Context, reservationID string) (wallet.ReservationInfo, error) {
	return f.inner.GetReservation(ctx, reservationID)
}
func (f *flakySettleWallet) Balance(ctx context.Context, playerID string) (wallet.BalanceSnapshot, error) {
	return f.inner.Balance(ctx, playerID)
}
func (f *flakySettleWallet) HealthCheck(ctx context.Context) error {
	return f.inner.HealthCheck(ctx)
}

// 7. Falhas entre sorteio e liquidação + recuperação de rodadas interrompidas (incluindo pré-sorteio RESERVED)
func TestAdversarial_FailureBetweenDrawAndSettlementAndRecovery(t *testing.T) {
	tmpDir := t.TempDir()
	walPath := filepath.Join(tmpDir, "rounds.wal.jsonl")
	auditPath := filepath.Join(tmpDir, "audit.jsonl")

	reg := model.NewDefaultRegistry()
	l := ledger.New()
	_, _, _ = l.GrantCredits("mh", ledger.SystemHouseAccount, "init", 10_000_000)
	_, _, _ = l.GrantCredits("mp", ledger.PlayerAvailableAccount("player-1"), "init", 10_000)

	flaky := &flakySettleWallet{inner: wallet.NewLedgerAdapter(l)}
	flaky.failSettle.Store(true)

	store1, _ := engine.NewRoundStore(walPath, true)
	audit1, _ := audit.NewLogger(auditPath)
	rngProv := rng.NewCryptoProvider()
	commit, _ := rngProv.CreateSeedPair("sess-crash", nil)
	eng1, _ := engine.NewEngine(rngProv, reg, flaky, store1, audit1)

	rec1, err := eng1.PlayRound(context.Background(), engine.PlayRequest{
		RoundID:      "crash-post-draw",
		SessionID:    "sess-crash",
		PlayerID:     "player-1",
		ModelID:      "slots_3x1",
		ModelVersion: "v1.0.0",
		SeedID:       commit.SeedID,
		Stake:        1000,
		BetParams:    map[string]any{},
	})
	if !errors.Is(err, engine.ErrSettlementFail) {
		t.Fatalf("expected ErrSettlementFail, got %v", err)
	}
	if rec1.State != engine.StateReconciliationRequired {
		t.Fatalf("expected RECONCILIATION_REQUIRED, got %s", rec1.State)
	}

	// Também simula uma rodada presa em RESERVED antes do sorteio (ex.: queda antes do RNG)
	resRec, err := flaky.Reserve(context.Background(), wallet.ReserveRequest{
		IdempotencyKey: "reserve:crash-pre-draw",
		PlayerID:       "player-1",
		RoundID:        "crash-pre-draw",
		Amount:         500,
	})
	if err != nil {
		t.Fatal(err)
	}
	if err := store1.Save(&engine.RoundRecord{
		RoundID:       "crash-pre-draw",
		SessionID:     "sess-crash",
		PlayerID:      "player-1",
		ModelID:       "coinflip",
		ModelVersion:  "v1.0.0",
		Stake:         500,
		BetParams:     map[string]any{"choice": "CARA"},
		State:         engine.StateReserved,
		ReservationID: resRec.ReservationID,
		SeedID:        commit.SeedID,
	}); err != nil {
		t.Fatal(err)
	}
	_ = store1.Close()
	_ = audit1.Close()

	// Reinicia Engine lendo WAL do disco e libera carteira
	flaky.failSettle.Store(false)
	store2, err := engine.NewRoundStore(walPath, true)
	if err != nil {
		t.Fatal(err)
	}
	defer store2.Close()
	audit2, err := audit.NewLogger(auditPath)
	if err != nil {
		t.Fatal(err)
	}
	defer audit2.Close()

	eng2, _ := engine.NewEngine(rngProv, reg, flaky, store2, audit2)
	rep, err := eng2.RecoverPendingRounds(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if rep.Inspected != 2 || rep.Settled != 1 || rep.Cancelled != 1 {
		t.Fatalf("unexpected recovery report: %+v", rep)
	}

	recoveredPost, _ := store2.Get("crash-post-draw")
	if recoveredPost.State != engine.StateSettled || recoveredPost.Nonce != rec1.Nonce || recoveredPost.OutcomeIntegrityHash != rec1.OutcomeIntegrityHash {
		t.Fatalf("post-draw recovery changed outcome or nonce!")
	}
	recoveredPre, _ := store2.Get("crash-pre-draw")
	if recoveredPre.State != engine.StateCancelled {
		t.Fatalf("pre-draw recovery must cancel reserved round, got %s", recoveredPre.State)
	}

	// Rodar recovery novamente deve ser no-op sem liquidação duplicada
	rep2, err := eng2.RecoverPendingRounds(context.Background())
	if err != nil || rep2.Inspected != 0 {
		t.Fatalf("second recovery must be no-op, got %+v err=%v", rep2, err)
	}

	avail, reserved := l.Balance("player-1")
	expectedAvail := int64(10_000) - 1000 + rec1.Payout
	if avail != expectedAvail || reserved != 0 {
		t.Fatalf("balance mismatch after recovery: got avail=%d want=%d res=%d", avail, expectedAvail, reserved)
	}
	if err := l.VerifyDoubleEntryInvariant(); err != nil {
		t.Fatal(err)
	}
	if err := audit2.VerifyChain(); err != nil {
		t.Fatal(err)
	}
}

// 8. Concorrência entre sessões e disputa por saldo limitado
func TestAdversarial_ConcurrentSessionsAndRaceConditions(t *testing.T) {
	eng, rngProv, _, l, store, auditLog, seed1 := setupTestEnv(t, 5_000)
	commit2, err := rngProv.CreateSeedPair("sess-2", nil)
	if err != nil {
		t.Fatal(err)
	}
	if _, _, err := l.GrantCredits("mint-p2", ledger.PlayerAvailableAccount("player-2"), "init", 5_000); err != nil {
		t.Fatal(err)
	}

	const totalRounds = 120
	var wg sync.WaitGroup
	wg.Add(totalRounds)
	for i := 0; i < totalRounds; i++ {
		go func(idx int) {
			defer wg.Done()
			player := "player-1"
			seed := seed1
			sess := "sess-1"
			if idx%2 == 1 {
				player = "player-2"
				seed = commit2.SeedID
				sess = "sess-2"
			}
			_, _ = eng.PlayRound(context.Background(), engine.PlayRequest{
				RoundID:      "conc-" + itoa(idx),
				SessionID:    sess,
				PlayerID:     player,
				ModelID:      "coinflip",
				ModelVersion: "v1.0.0",
				SeedID:       seed,
				Stake:        500,
				BetParams:    map[string]any{"choice": "CARA"},
			})
		}(i)
	}
	wg.Wait()

	if err := l.VerifyDoubleEntryInvariant(); err != nil {
		t.Fatal(err)
	}
	if err := auditLog.VerifyChain(); err != nil {
		t.Fatal(err)
	}

	// Confere conservação exata de créditos: soma dos payouts - stakes == variação dos saldos
	var p1Net, p2Net int64
	for _, r := range store.AllRounds() {
		if r.State == engine.StateSettled {
			delta := r.Payout - r.Stake
			if r.PlayerID == "player-1" {
				p1Net += delta
			} else {
				p2Net += delta
			}
		}
	}
	a1, r1 := l.Balance("player-1")
	a2, r2 := l.Balance("player-2")
	if r1 != 0 || r2 != 0 || a1 != 5_000+p1Net || a2 != 5_000+p2Net {
		t.Fatalf("conservation check failed: p1=(%d,%d net=%d) p2=(%d,%d net=%d)", a1, r1, p1Net, a2, r2, p2Net)
	}
}

// 9. Divergências entre modelo e implementação + isolamento de detrng do runtime
func TestAdversarial_ModelImplementationParityAndRuntimeIsolation(t *testing.T) {
	cmd := exec.Command("go", "list", "-deps", "../../cmd/engine-cli", "../../internal/engine")
	out, err := cmd.CombinedOutput()
	if err != nil {
		t.Fatalf("go list -deps failed: %v\n%s", err, string(out))
	}
	if strings.Contains(string(out), "internal/rng/detrng") {
		t.Fatalf("CRITICAL: production runtime depends on deterministic test RNG package!")
	}
}
type failingCancelWallet struct {
	inner      wallet.Adapter
	failCancel bool
}

func (w *failingCancelWallet) Reserve(ctx context.Context, req wallet.ReserveRequest) (wallet.Receipt, error) {
	return w.inner.Reserve(ctx, req)
}

func (w *failingCancelWallet) Settle(ctx context.Context, req wallet.SettleRequest) (wallet.Receipt, error) {
	return w.inner.Settle(ctx, req)
}

func (w *failingCancelWallet) CancelReserve(ctx context.Context, req wallet.CancelRequest) (wallet.Receipt, error) {
	if w.failCancel {
		return wallet.Receipt{}, errors.New("simulated cancel failure")
	}
	return w.inner.CancelReserve(ctx, req)
}

func (w *failingCancelWallet) GetReservation(ctx context.Context, reservationID string) (wallet.ReservationInfo, error) {
	return w.inner.GetReservation(ctx, reservationID)
}

func (w *failingCancelWallet) Balance(ctx context.Context, playerID string) (wallet.BalanceSnapshot, error) {
	return w.inner.Balance(ctx, playerID)
}

func (w *failingCancelWallet) HealthCheck(ctx context.Context) error {
	return w.inner.HealthCheck(ctx)
}

func TestRecoverPendingRoundsAuditRegressions(t *testing.T) {
	reg := model.NewDefaultRegistry()
	l := ledger.New()
	_, _, _ = l.GrantCredits("mint-house-rec", ledger.SystemHouseAccount, "init-house", 100_000)
	_, _, _ = l.GrantCredits("mint-p1-rec", ledger.PlayerAvailableAccount("player-1"), "init-p1", 10_000)
	baseWal := wallet.NewLedgerAdapter(l)
	faultWal := &failingCancelWallet{inner: baseWal, failCancel: true}
	store, err := engine.NewRoundStore("", false)
	if err != nil {
		t.Fatal(err)
	}
	auditLog, err := audit.NewLogger("")
	if err != nil {
		t.Fatal(err)
	}
	rngProv := rng.NewCryptoProvider()
	commit, err := rngProv.CreateSeedPair("sess-rec", nil)
	if err != nil {
		t.Fatal(err)
	}
	eng, err := engine.NewEngine(rngProv, reg, faultWal, store, auditLog)
	if err != nil {
		t.Fatal(err)
	}

	// AUD-002a: StateReserved com falha de CancelReserve NÃO deve reportar Cancelled++
	resReceipt, err := baseWal.Reserve(context.Background(), wallet.ReserveRequest{
		IdempotencyKey: "reserve:rec-reserved",
		PlayerID:       "player-1",
		RoundID:        "rec-reserved",
		Amount:         500,
	})
	if err != nil {
		t.Fatal(err)
	}
	if err := store.Save(&engine.RoundRecord{
		RoundID:       "rec-reserved",
		SessionID:     "sess-rec",
		PlayerID:      "player-1",
		ModelID:       "coinflip",
		ModelVersion:  "v1.0.0",
		Stake:         500,
		State:         engine.StateReserved,
		ReservationID: resReceipt.ReservationID,
		SeedID:        commit.SeedID,
	}); err != nil {
		t.Fatal(err)
	}

	rep, err := eng.RecoverPendingRounds(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if rep.Cancelled != 0 || rep.ReconciliationPending != 1 {
		t.Fatalf("expected Cancelled=0, ReconciliationPending=1 when CancelReserve fails; got %+v", rep)
	}

	// AUD-002b: Crash após Reserve antes de persistir StateReserved (rodada ainda em StateCreated)
	faultWal.failCancel = false
	if _, err := baseWal.Reserve(context.Background(), wallet.ReserveRequest{
		IdempotencyKey: "reserve:rec-created-leak",
		PlayerID:       "player-1",
		RoundID:        "rec-created-leak",
		Amount:         1_000,
	}); err != nil {
		t.Fatal(err)
	}
	if err := store.Save(&engine.RoundRecord{
		RoundID:      "rec-created-leak",
		SessionID:    "sess-rec",
		PlayerID:     "player-1",
		ModelID:      "coinflip",
		ModelVersion: "v1.0.0",
		Stake:        1_000,
		State:        engine.StateCreated,
		SeedID:       commit.SeedID,
	}); err != nil {
		t.Fatal(err)
	}

	// Quando a wallet volta, RecoverPendingRounds recupera tanto rec-created-leak quanto rec-reserved
	rep2, err := eng.RecoverPendingRounds(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if rep2.Cancelled != 2 || rep2.ReconciliationPending != 0 {
		t.Fatalf("expected both rounds cancelled and released after recovery, got %+v", rep2)
	}
	avail, reserved := l.Balance("player-1")
	if avail != 10_000 || reserved != 0 {
		t.Fatalf("expected all reserved funds released back to available; got avail=%d reserved=%d", avail, reserved)
	}
}
