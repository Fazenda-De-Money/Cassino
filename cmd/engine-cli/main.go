package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"os"
	"path/filepath"

	"core-zero/internal/audit"
	"core-zero/internal/engine"
	"core-zero/internal/ledger"
	"core-zero/internal/model"
	"core-zero/internal/rng"
	"core-zero/internal/verifier"
	"core-zero/internal/wallet"
)

func main() {
	if len(os.Args) < 2 {
		fmt.Fprintln(os.Stderr, "uso: engine-cli <demo|recover-demo|export-draws|bench-latency|models>")
		os.Exit(2)
	}
	switch os.Args[1] {
	case "demo":
		must(runDemo())
	case "recover-demo":
		must(runRecoverDemo())
	case "export-draws":
		must(runExportDraws(os.Args[2:]))
	case "bench-latency":
		must(runBenchLatency(os.Args[2:]))
	case "models":
		must(runModels())
	default:
		fmt.Fprintf(os.Stderr, "subcomando desconhecido: %s\n", os.Args[1])
		os.Exit(2)
	}
}

func must(err error) {
	if err != nil {
		fmt.Fprintf(os.Stderr, "erro: %v\n", err)
		os.Exit(1)
	}
}

func runModels() error {
	reg := model.NewDefaultRegistry()
	enc := json.NewEncoder(os.Stdout)
	enc.SetIndent("", "  ")
	return enc.Encode(reg.List())
}

func runDemo() error {
	ctx := context.Background()
	reg := model.NewDefaultRegistry()
	l := ledger.New()
	if _, _, err := l.GrantCredits("mint-house", ledger.SystemHouseAccount, "init", 10_000_000); err != nil {
		return err
	}
	if _, _, err := l.GrantCredits("mint-player", ledger.PlayerAvailableAccount("player-demo"), "init", 100_000); err != nil {
		return err
	}

	wal := wallet.NewLedgerAdapter(l)
	store, err := engine.NewRoundStore("", false)
	if err != nil {
		return err
	}
	auditLog, err := audit.NewLogger("")
	if err != nil {
		return err
	}
	rngProv := rng.NewCryptoProvider()
	eng, err := engine.NewEngine(rngProv, reg, wal, store, auditLog)
	if err != nil {
		return err
	}

	clientSeed := "demo-player-seed"
	commit, err := rngProv.CreateSeedPair("sess-demo", &clientSeed)
	if err != nil {
		return err
	}

	reqs := []engine.PlayRequest{
		{RoundID: "demo-r1", SessionID: "sess-demo", PlayerID: "player-demo", ModelID: "coinflip", ModelVersion: "v1.0.0", SeedID: commit.SeedID, Stake: 500, BetParams: map[string]any{"choice": "CARA"}},
		{RoundID: "demo-r2", SessionID: "sess-demo", PlayerID: "player-demo", ModelID: "dice", ModelVersion: "v1.0.0", SeedID: commit.SeedID, Stake: 500, BetParams: map[string]any{"mode": "EXACT", "target": 6}},
		{RoundID: "demo-r3", SessionID: "sess-demo", PlayerID: "player-demo", ModelID: "roulette_eu", ModelVersion: "v1.0.0", SeedID: commit.SeedID, Stake: 500, BetParams: map[string]any{"mode": "RED"}},
		{RoundID: "demo-r4", SessionID: "sess-demo", PlayerID: "player-demo", ModelID: "slots_3x1", ModelVersion: "v1.0.0", SeedID: commit.SeedID, Stake: 1000, BetParams: map[string]any{}},
	}

	rounds := make([]*engine.RoundRecord, 0, len(reqs))
	for _, r := range reqs {
		rec, err := eng.PlayRound(ctx, r)
		if err != nil {
			return err
		}
		rounds = append(rounds, rec)
		fmt.Printf("Rodada %-7s | Modelo %-11s | Nonce %d | Resultado %-16s | Won=%-5v | Payout=%d\n",
			rec.RoundID, rec.ModelID, rec.Nonce, rec.Outcome.Value, rec.Outcome.Won, rec.Payout)
	}

	revealedSeed, nextCommit, err := rngProv.RotateSeed("sess-demo", commit.SeedID, nil)
	if err != nil {
		return err
	}
	if _, err := auditLog.Append("SEED_ROTATED_REVEALED", "", "sess-demo", map[string]any{
		"old_seed_id":      commit.SeedID,
		"server_seed":      revealedSeed,
		"server_seed_hash": commit.ServerSeedHash,
		"next_seed_id":     nextCommit.SeedID,
	}); err != nil {
		return err
	}

	for _, rec := range rounds {
		rep := verifier.Verify(reg, verifier.VerifyInput{
			ServerSeedHex:          revealedSeed,
			ExpectedServerSeedHash: rec.ServerSeedHash,
			ClientSeed:             rec.ClientSeed,
			Nonce:                  rec.Nonce,
			ModelID:                rec.ModelID,
			ModelVersion:           rec.ModelVersion,
			ExpectedSpecDigest:     rec.ModelSpecDigest,
			Stake:                  rec.Stake,
			BetParams:              rec.BetParams,
			ExpectedOutcome:        *rec.Outcome,
			ExpectedPayout:         rec.Payout,
		})
		if !rep.Valid {
			return fmt.Errorf("verificação falhou para %s: %s", rec.RoundID, rep.Error)
		}
	}
	if err := auditLog.VerifyChain(); err != nil {
		return err
	}
	if err := l.VerifyDoubleEntryInvariant(); err != nil {
		return err
	}
	avail, reserved := l.Balance("player-demo")
	fmt.Printf("OK: 4 rodadas verificadas | Audit chain válida (%d eventos) | Double-entry=0 | Saldo player-demo: available=%d reserved=%d\n",
		len(auditLog.Events()), avail, reserved)
	return nil
}

type faultySettleWallet struct {
	inner      wallet.Adapter
	failSettle bool
}

func (f *faultySettleWallet) Reserve(ctx context.Context, req wallet.ReserveRequest) (wallet.Receipt, error) {
	return f.inner.Reserve(ctx, req)
}
func (f *faultySettleWallet) Settle(ctx context.Context, req wallet.SettleRequest) (wallet.Receipt, error) {
	if f.failSettle {
		f.failSettle = false
		return wallet.Receipt{}, errors.New("simulated crash before settlement commit")
	}
	return f.inner.Settle(ctx, req)
}
func (f *faultySettleWallet) CancelReserve(ctx context.Context, req wallet.CancelRequest) (wallet.Receipt, error) {
	return f.inner.CancelReserve(ctx, req)
}
func (f *faultySettleWallet) GetReservation(ctx context.Context, reservationID string) (wallet.ReservationInfo, error) {
	return f.inner.GetReservation(ctx, reservationID)
}
func (f *faultySettleWallet) Balance(ctx context.Context, playerID string) (wallet.BalanceSnapshot, error) {
	return f.inner.Balance(ctx, playerID)
}
func (f *faultySettleWallet) HealthCheck(ctx context.Context) error {
	return f.inner.HealthCheck(ctx)
}

func runRecoverDemo() error {
	ctx := context.Background()
	tmpDir, err := os.MkdirTemp("", "core-zero-recover-*")
	if err != nil {
		return err
	}
	defer os.RemoveAll(tmpDir)

	walPath := filepath.Join(tmpDir, "rounds.wal.jsonl")
	auditPath := filepath.Join(tmpDir, "audit.jsonl")

	reg := model.NewDefaultRegistry()
	l := ledger.New()
	if _, _, err := l.GrantCredits("mint-house", ledger.SystemHouseAccount, "init", 1_000_000); err != nil {
		return err
	}
	if _, _, err := l.GrantCredits("mint-p", ledger.PlayerAvailableAccount("p-recover"), "init", 10_000); err != nil {
		return err
	}

	fw := &faultySettleWallet{inner: wallet.NewLedgerAdapter(l), failSettle: true}
	store1, err := engine.NewRoundStore(walPath, true)
	if err != nil {
		return err
	}
	audit1, err := audit.NewLogger(auditPath)
	if err != nil {
		return err
	}
	rngProv := rng.NewCryptoProvider()
	commit, err := rngProv.CreateSeedPair("sess-rec", nil)
	if err != nil {
		return err
	}

	eng1, err := engine.NewEngine(rngProv, reg, fw, store1, audit1)
	if err != nil {
		return err
	}

	recBefore, err := eng1.PlayRound(ctx, engine.PlayRequest{
		RoundID:      "rec-round-1",
		SessionID:    "sess-rec",
		PlayerID:     "p-recover",
		ModelID:      "coinflip",
		ModelVersion: "v1.0.0",
		SeedID:       commit.SeedID,
		Stake:        1000,
		BetParams:    map[string]any{"choice": "CARA"},
	})
	if err == nil {
		return errors.New("esperava erro simulado de liquidação")
	}
	fmt.Printf("1) Falha pós-sorteio capturada: state=%s nonce=%d outcome=%s payout=%d\n",
		recBefore.State, recBefore.Nonce, recBefore.Outcome.Value, recBefore.Payout)
	if err := store1.Close(); err != nil {
		return err
	}
	if err := audit1.Close(); err != nil {
		return err
	}

	store2, err := engine.NewRoundStore(walPath, true)
	if err != nil {
		return err
	}
	defer store2.Close()
	audit2, err := audit.NewLogger(auditPath)
	if err != nil {
		return err
	}
	defer audit2.Close()

	eng2, err := engine.NewEngine(rngProv, reg, fw, store2, audit2)
	if err != nil {
		return err
	}
	rep, err := eng2.RecoverPendingRounds(ctx)
	if err != nil {
		return err
	}
	recAfter, ok := store2.Get("rec-round-1")
	if !ok {
		return errors.New("rodada recuperada não encontrada")
	}
	if recAfter.Nonce != recBefore.Nonce || recAfter.OutcomeIntegrityHash != recBefore.OutcomeIntegrityHash || recAfter.State != engine.StateSettled {
		return errors.New("divergência durante recuperação de crash")
	}
	if err := audit2.VerifyChain(); err != nil {
		return err
	}
	if err := l.VerifyDoubleEntryInvariant(); err != nil {
		return err
	}
	avail, reserved := l.Balance("p-recover")
	fmt.Printf("2) Recuperação concluída: inspected=%d settled=%d | state=%s | mesmo nonce=%d | available=%d reserved=%d | audit válido\n",
		rep.Inspected, rep.Settled, recAfter.State, recAfter.Nonce, avail, reserved)
	return nil
}
