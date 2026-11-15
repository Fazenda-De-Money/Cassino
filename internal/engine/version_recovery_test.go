package engine_test

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"errors"
	"math"
	"path/filepath"
	"testing"

	"core-zero/internal/audit"
	"core-zero/internal/engine"
	"core-zero/internal/ledger"
	"core-zero/internal/model"
	"core-zero/internal/rng"
	"core-zero/internal/verifier"
	"core-zero/internal/wallet"
)

type variantCoinFlipModel struct {
	inner   *model.CoinFlipModel
	meta    model.Metadata
	multNum int64
}

func newVariantCoinFlip(version string, multNum int64, digestSeed string) *variantCoinFlipModel {
	inner := model.NewCoinFlipModel()
	meta := inner.Metadata()
	meta.Version = version
	meta.Paytable[0].MultiplierNum = multNum
	m := float64(multNum) / 100.0
	rtp := 0.5 * m
	variance := 0.5*m*m - rtp*rtp
	meta.Modes[0].TheoreticalRTP = rtp
	meta.Modes[0].HouseEdge = 1.0 - rtp
	meta.Modes[0].Variance = variance
	meta.Modes[0].StdDev = math.Sqrt(variance)
	sum := sha256.Sum256([]byte(digestSeed))
	meta.SpecDigest = hex.EncodeToString(sum[:])
	return &variantCoinFlipModel{inner: inner, meta: meta, multNum: multNum}
}

func (v *variantCoinFlipModel) Identity() (string, string, string) {
	return v.meta.ID, v.meta.Version, v.meta.SpecDigest
}

func (v *variantCoinFlipModel) Metadata() model.Metadata {
	return v.meta.Clone()
}

func (v *variantCoinFlipModel) ValidateParams(p map[string]any) (model.ValidatedParams, error) {
	return v.inner.ValidateParams(p)
}

func (v *variantCoinFlipModel) Evaluate(stream rng.Stream, p model.ValidatedParams) (model.Outcome, error) {
	out, err := v.inner.Evaluate(stream, p)
	if err != nil {
		return out, err
	}
	out.ModelVersion = v.meta.Version
	out.SpecDigest = v.meta.SpecDigest
	if out.Won {
		out.MultiplierNum = v.multNum
	}
	return out, nil
}

type failOnceSettleWallet struct {
	*wallet.LedgerAdapter
	failSettle bool
}

func (w *failOnceSettleWallet) Settle(ctx context.Context, req wallet.SettleRequest) (wallet.Receipt, error) {
	if w.failSettle {
		w.failSettle = false
		return wallet.Receipt{}, errors.New("simulated crash before settle")
	}
	return w.LedgerAdapter.Settle(ctx, req)
}

func TestVersionedWALRecovery_PreservesOriginalVersionWithoutReinterpretation(t *testing.T) {
	tmp := t.TempDir()
	walPath := filepath.Join(tmp, "rounds.wal.jsonl")
	seedPath := filepath.Join(tmp, "seeds.wal.jsonl")
	auditPath := filepath.Join(tmp, "audit.jsonl")

	l := ledger.New()
	_, _, _ = l.GrantCredits("house", ledger.SystemHouseAccount, "init", 1_000_000)
	_, _, _ = l.GrantCredits("player", ledger.PlayerAvailableAccount("player-ver"), "init", 100_000)

	seedWAL, seedEvents, err := rng.OpenSeedWALStore(seedPath, true)
	if err != nil {
		t.Fatal(err)
	}
	cp, err := rng.NewCryptoProviderWithStore(seedWAL, seedEvents)
	if err != nil {
		t.Fatal(err)
	}
	commit, err := cp.CreateSeedPair("sess-ver", nil)
	if err != nil {
		t.Fatal(err)
	}

	// Registro fase 1: apenas v1.0.0.
	regV1 := model.NewRegistry()
	v10 := model.NewCoinFlipModel()
	_ = regV1.Register(v10)
	regV1.Freeze()

	store1, err := engine.NewRoundStore(walPath, true)
	if err != nil {
		t.Fatal(err)
	}
	audit1, err := audit.NewLogger(auditPath)
	if err != nil {
		t.Fatal(err)
	}
	walAdapter := &failOnceSettleWallet{LedgerAdapter: wallet.NewLedgerAdapter(l), failSettle: true}
	eng1, err := engine.NewEngine(cp, regV1, walAdapter, store1, audit1)
	if err != nil {
		t.Fatal(err)
	}

	// Executa rodada v1.0.0 interrompida após OUTCOME_GENERATED.
	preRec, err := eng1.PlayRound(context.Background(), engine.PlayRequest{
		RoundID:      "round-v10-persisted",
		SessionID:    "sess-ver",
		PlayerID:     "player-ver",
		ModelID:      "coinflip",
		ModelVersion: "v1.0.0",
		SeedID:       commit.SeedID,
		Stake:        1000,
		BetParams:    map[string]any{"choice": "CARA"},
	})
	if err == nil || preRec.Outcome == nil || preRec.ModelVersion != "v1.0.0" {
		t.Fatalf("esperado erro de liquidação após OUTCOME_GENERATED v1.0.0, obtido rec=%+v err=%v", preRec, err)
	}
	origOutcome := *preRec.Outcome
	origPayout := preRec.Payout
	origDigest := preRec.ModelSpecDigest

	_ = store1.Close()
	_ = audit1.Close()
	_ = seedWAL.Close()

	// Reinicia motor com v1.0.0 e nova v1.1.0 (latest = v1.1.0, multiplicador distinto).
	seedWAL2, seedEvents2, err := rng.OpenSeedWALStore(seedPath, true)
	if err != nil {
		t.Fatal(err)
	}
	defer seedWAL2.Close()
	cp2, err := rng.NewCryptoProviderWithStore(seedWAL2, seedEvents2)
	if err != nil {
		t.Fatal(err)
	}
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

	regBoth := model.NewRegistry()
	_ = regBoth.Register(model.NewCoinFlipModel())
	v11 := newVariantCoinFlip("v1.1.0", 190, "coinflip-v1.1.0-experimental")
	_ = regBoth.Register(v11)
	regBoth.Freeze()

	eng2, err := engine.NewEngine(cp2, regBoth, wallet.NewLedgerAdapter(l), store2, audit2)
	if err != nil {
		t.Fatal(err)
	}

	rep, err := eng2.RecoverPendingRounds(context.Background())
	if err != nil || rep.Settled != 1 {
		t.Fatalf("RecoverPendingRounds falhou: rep=%+v err=%v", rep, err)
	}
	recovered, ok := eng2.GetRound("round-v10-persisted")
	if !ok || recovered.State != engine.StateSettled {
		t.Fatalf("rodada não liquidada após recovery: %+v", recovered)
	}
	if recovered.ModelVersion != "v1.0.0" || recovered.ModelSpecDigest != origDigest || recovered.Payout != origPayout || recovered.Outcome.MultiplierNum != origOutcome.MultiplierNum {
		t.Fatalf("recovery reinterpretou versão antiga indevidamente: %+v vs origPayout=%d", recovered, origPayout)
	}

	// Nova rodada sem versão explícita resolve para latest (v1.1.0).
	newRec, err := eng2.PlayRound(context.Background(), engine.PlayRequest{
		RoundID:   "round-v11-latest",
		SessionID: "sess-ver",
		PlayerID:  "player-ver",
		ModelID:   "coinflip",
		SeedID:    commit.SeedID,
		Stake:     1000,
		BetParams: map[string]any{"choice": "CARA"},
	})
	if err != nil || newRec.ModelVersion != "v1.1.0" {
		t.Fatalf("nova rodada sem versão deveria usar latest v1.1.0; got=%s err=%v", newRec.ModelVersion, err)
	}

	// Verifica que a rodada histórica continua verificável sob o registro misto após rotacionar semente.
	revealedHex, _, err := cp2.RotateSeed("sess-ver", commit.SeedID, nil)
	if err != nil {
		t.Fatal(err)
	}
	vRep := verifier.Verify(regBoth, verifier.VerifyInput{
		ServerSeedHex:          revealedHex,
		ExpectedServerSeedHash: recovered.ServerSeedHash,
		ClientSeed:             recovered.ClientSeed,
		Nonce:                  recovered.Nonce,
		ModelID:                recovered.ModelID,
		ModelVersion:           recovered.ModelVersion,
		ExpectedSpecDigest:     recovered.ModelSpecDigest,
		Stake:                  recovered.Stake,
		BetParams:              recovered.BetParams,
		ExpectedOutcome:        *recovered.Outcome,
		ExpectedPayout:         recovered.Payout,
	})
	if !vRep.Valid {
		t.Fatalf("verificação independente da rodada v1.0.0 falhou sob registro v1.0+v1.1: %+v", vRep)
	}
}

func TestVersionedWALRecovery_FailsClosedWhenHistoricalDigestMutated(t *testing.T) {
	tmp := t.TempDir()
	walPath := filepath.Join(tmp, "rounds.wal.jsonl")

	l := ledger.New()
	_, _, _ = l.GrantCredits("house", ledger.SystemHouseAccount, "init", 1_000_000)
	_, _, _ = l.GrantCredits("player", ledger.PlayerAvailableAccount("player-tamper"), "init", 100_000)
	cp := rng.NewCryptoProvider()
	commit, _ := cp.CreateSeedPair("sess-tamper", nil)

	regOrig := model.NewDefaultRegistry()
	store1, _ := engine.NewRoundStore(walPath, true)
	audit1, _ := audit.NewLogger("")
	walFail := &failOnceSettleWallet{LedgerAdapter: wallet.NewLedgerAdapter(l), failSettle: true}
	eng1, _ := engine.NewEngine(cp, regOrig, walFail, store1, audit1)

	_, err := eng1.PlayRound(context.Background(), engine.PlayRequest{
		RoundID:      "round-pin-check",
		SessionID:    "sess-tamper",
		PlayerID:     "player-tamper",
		ModelID:      "coinflip",
		ModelVersion: "v1.0.0",
		SeedID:       commit.SeedID,
		Stake:        1000,
		BetParams:    map[string]any{"choice": "CARA"},
	})
	if err == nil {
		t.Fatal("esperado erro de settle simulado")
	}
	_ = store1.Close()

	// Registro posterior tenta registrar "v1.0.0" com SpecDigest diferente (adulterado).
	regBad := model.NewRegistry()
	_ = regBad.Register(newVariantCoinFlip("v1.0.0", 196, "tampered-digest"))
	regBad.Freeze()

	store2, _ := engine.NewRoundStore(walPath, true)
	defer store2.Close()
	eng2, _ := engine.NewEngine(cp, regBad, wallet.NewLedgerAdapter(l), store2, audit1)

	rep, err := eng2.RecoverPendingRounds(context.Background())
	if err != nil {
		t.Fatal(err)
	}
	if rep.Settled != 0 || rep.ReconciliationPending != 1 {
		t.Fatalf("recovery deveria recusar liquidação com SpecDigest divergente: %+v", rep)
	}
}
