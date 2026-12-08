package engine

import (
	"context"
	"encoding/hex"
	"encoding/json"
	"errors"
	"path/filepath"
	"strings"
	"sync"
	"testing"
	"time"

	"core-zero/internal/audit"
	"core-zero/internal/ledger"
	"core-zero/internal/model"
	"core-zero/internal/rng"
	"core-zero/internal/verifier"
	"core-zero/internal/wallet"
)

type crashFakeClock struct {
	mu sync.Mutex
	t  time.Time
}

func (c *crashFakeClock) now() time.Time {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.t
}

func (c *crashFakeClock) set(t time.Time) {
	c.mu.Lock()
	defer c.mu.Unlock()
	c.t = t
}

type crashEnv struct {
	eng    *Engine
	ledger *ledger.Ledger
	rng    *rng.CryptoProvider
	clock  *crashFakeClock
	seedID string
}

const crashTestSession = "sess-crash-1"
const crashTestPlayer = "player-crash-1"

func newCrashEnv(t *testing.T, walPath string) *crashEnv {
	t.Helper()
	l := ledger.New()
	_, _, _ = l.GrantCredits("h-init", ledger.SystemHouseAccount, "init", 1_000_000_000)
	_, _, _ = l.GrantCredits("p-init", ledger.PlayerAvailableAccount(crashTestPlayer), "init", 1_000_000)
	cp := rng.NewCryptoProvider()
	commit, err := cp.CreateSeedPair(crashTestSession, nil)
	if err != nil {
		t.Fatal(err)
	}
	env := &crashEnv{ledger: l, rng: cp, clock: &crashFakeClock{t: time.UnixMilli(1_800_000_000_000)}, seedID: commit.SeedID}
	env.eng = env.newEngine(t, walPath)
	return env
}

func (env *crashEnv) newEngine(t *testing.T, walPath string) *Engine {
	t.Helper()
	store, err := NewRoundStore(walPath, walPath != "")
	if err != nil {
		t.Fatal(err)
	}
	auditLog, err := audit.NewLogger("")
	if err != nil {
		t.Fatal(err)
	}
	e, err := NewEngine(env.rng, model.NewDefaultRegistry(), wallet.NewLedgerAdapter(env.ledger), store, auditLog)
	if err != nil {
		t.Fatal(err)
	}
	e.clock = env.clock.now
	return e
}

func (env *crashEnv) bet(t *testing.T, roundID string, stake, auto int64) (*RoundRecord, *crashFlight) {
	t.Helper()
	rec, err := env.eng.StartCrashRound(context.Background(), CrashBetRequest{
		RoundID: roundID, SessionID: crashTestSession, PlayerID: crashTestPlayer, SeedID: env.seedID, Stake: stake, AutoCashoutX100: auto,
	})
	if err != nil {
		t.Fatalf("StartCrashRound(%s): %v", roundID, err)
	}
	if rec.State != StateInFlight || rec.Outcome != nil || rec.Nonce == 0 || rec.Flight == nil {
		t.Fatalf("decolagem deveria ficar IN_FLIGHT sem outcome: %+v", rec)
	}
	f := env.eng.crash.get(roundID)
	if f == nil {
		t.Fatal("voo não registrado na memória do motor")
	}
	return rec, f
}

func (env *crashEnv) at(rec *RoundRecord, ms int64) {
	env.clock.set(time.UnixMilli(rec.Flight.StartedAtUnixMs + ms))
}

func TestCrashTimelineHelpers(t *testing.T) {
	for _, x := range []int64{101, 150, 200, 342, 1000, model.CrashMaxX100, model.CrashMaxX100 + 1} {
		ms := CrashMsToReach(x)
		if CrashMultiplierX100At(ms) < x || (ms > 0 && CrashMultiplierX100At(ms-1) >= x) {
			t.Fatalf("CrashMsToReach(%d)=%d não é o primeiro instante do alvo", x, ms)
		}
	}
	if CrashMultiplierX100At(0) != 100 || CrashEndsAtMs(model.CrashMaxX100) > 300_000 {
		t.Fatal("curva deve partir de 1.00x e terminar bem antes do TTL de 300 s da reserva")
	}
}

func TestCrashManualCashoutOrCrashSettlesThroughWallet(t *testing.T) {
	env := newCrashEnv(t, "")
	const stake = 1_000
	for i := 0; i < 40; i++ {
		id := "crash-manual-" + string(rune('a'+i%26)) + string(rune('a'+i/26))
		availBefore, _ := env.ledger.Balance(crashTestPlayer)
		rec, f := env.bet(t, id, stake, 0)
		if _, reserved := env.ledger.Balance(crashTestPlayer); reserved != stake {
			t.Fatalf("aposta deveria ficar reservada durante o voo, reservado=%d", reserved)
		}
		env.at(rec, 10)
		if _, err := env.eng.CashOutCrashRound(context.Background(), id, crashTestSession, crashTestPlayer); !errors.Is(err, ErrCrashCashoutTooEarly) {
			t.Fatalf("cash-out em 1.00x deveria ser recusado, obtido %v", err)
		}

		wantResolution, wantCashout, wantPayout := CrashResolutionCrash, int64(0), int64(0)
		if f.crashX100 >= 150 {
			env.at(rec, CrashMsToReach(150))
			wantResolution, wantCashout, wantPayout = CrashResolutionManual, 150, 1_500
		} else {
			env.at(rec, CrashEndsAtMs(f.crashX100))
		}
		crashX100 := f.crashX100
		out, err := env.eng.CashOutCrashRound(context.Background(), id, crashTestSession, crashTestPlayer)
		if err != nil {
			t.Fatal(err)
		}
		if out.State != StateSettled || out.Flight.Resolution != wantResolution || out.Flight.CashoutX100 != wantCashout || out.Payout != wantPayout {
			t.Fatalf("queda %d: esperado %s/%d/%d, obtido %s/%s/%d/%d", crashX100, wantResolution, wantCashout, wantPayout, out.State, out.Flight.Resolution, out.Flight.CashoutX100, out.Payout)
		}
		if _, gotCrash, _, err := model.ParseCrashValue(out.Outcome.Value); err != nil || gotCrash != crashX100 {
			t.Fatalf("outcome deve revelar a mesma queda comprometida: %q (%v)", out.Outcome.Value, err)
		}
		availAfter, reserved := env.ledger.Balance(crashTestPlayer)
		if reserved != 0 || availAfter != availBefore-stake+wantPayout {
			t.Fatalf("saldo após liquidação inesperado: antes=%d depois=%d reservado=%d", availBefore, availAfter, reserved)
		}
		if env.eng.crash.get(id) != nil {
			t.Fatal("voo resolvido deveria sair da memória do motor")
		}
	}
}

func TestCrashAutoCashoutResolvedBySweeperAndRecovery(t *testing.T) {
	env := newCrashEnv(t, "")
	for i, id := range []string{"crash-auto-1", "crash-auto-2", "crash-auto-3", "crash-auto-4"} {
		rec, f := env.bet(t, id, 2_000, 200)
		env.at(rec, f.endsAtMs-1)
		if n := env.eng.ResolveDueCrashFlights(context.Background()); n != 0 {
			t.Fatalf("voo ainda no ar não pode ser liquidado, resolvidos=%d", n)
		}
		if rep, _ := env.eng.RecoverPendingRounds(context.Background()); rep.Settled != 0 || rep.Cancelled != 0 {
			t.Fatalf("recovery não pode mexer em voo no ar: %+v", rep)
		}
		env.at(rec, f.endsAtMs)
		if i%2 == 0 {
			if n := env.eng.ResolveDueCrashFlights(context.Background()); n != 1 {
				t.Fatalf("varredura deveria liquidar 1 voo vencido, obtido %d", n)
			}
		} else if rep, _ := env.eng.RecoverPendingRounds(context.Background()); rep.Settled != 1 {
			t.Fatalf("recovery deveria liquidar o voo vencido: %+v", rep)
		}
		got, _ := env.eng.GetRound(id)
		wantPayout, wantResolution := int64(0), CrashResolutionCrash
		if f.crashX100 >= 200 {
			wantPayout, wantResolution = 4_000, CrashResolutionAuto
		}
		if got.State != StateSettled || got.Flight.Resolution != wantResolution || got.Payout != wantPayout {
			t.Fatalf("queda %d com auto 2.00x: obtido %s/%s/%d", f.crashX100, got.State, got.Flight.Resolution, got.Payout)
		}
	}
}

func TestCrashOneFlightPerSessionBlocksSeedRotationAndReplays(t *testing.T) {
	env := newCrashEnv(t, "")
	rec, f := env.bet(t, "crash-guard-1", 1_000, 0)
	_, err := env.eng.StartCrashRound(context.Background(), CrashBetRequest{
		RoundID: "crash-guard-2", SessionID: crashTestSession, PlayerID: crashTestPlayer, SeedID: env.seedID, Stake: 1_000,
	})
	if !errors.Is(err, ErrCrashRoundInFlight) {
		t.Fatalf("segundo voo simultâneo na sessão deveria falhar, obtido %v", err)
	}
	rotated := false
	if err := env.eng.WithoutCrashFlight(crashTestSession, func() error { rotated = true; return nil }); !errors.Is(err, ErrCrashRoundInFlight) || rotated {
		t.Fatalf("rotação de semente deveria ser bloqueada durante o voo: %v", err)
	}
	replay, err := env.eng.StartCrashRound(context.Background(), CrashBetRequest{
		RoundID: "crash-guard-1", SessionID: crashTestSession, PlayerID: crashTestPlayer, SeedID: env.seedID, Stake: 1_000,
	})
	if err != nil || replay.Nonce != rec.Nonce || replay.State != StateInFlight {
		t.Fatalf("replay idempotente deveria devolver o mesmo voo: %+v %v", replay, err)
	}
	if _, reserved := env.ledger.Balance(crashTestPlayer); reserved != 1_000 {
		t.Fatalf("replay não pode reservar de novo, reservado=%d", reserved)
	}
	if _, err := env.eng.StartCrashRound(context.Background(), CrashBetRequest{
		RoundID: "crash-guard-1", SessionID: crashTestSession, PlayerID: crashTestPlayer, SeedID: env.seedID, Stake: 2_000,
	}); !errors.Is(err, ErrDuplicateRoundConflict) {
		t.Fatalf("mesmo round_id com stake diferente deveria conflitar, obtido %v", err)
	}
	if _, err := env.eng.CashOutCrashRound(context.Background(), "crash-guard-1", "sess-outra", crashTestPlayer); !errors.Is(err, ErrRoundForbidden) {
		t.Fatalf("cash-out por outra sessão deveria ser proibido, obtido %v", err)
	}

	raw, _ := json.Marshal(rec)
	if strings.Contains(string(raw), `"outcome"`) || strings.Contains(string(raw), "crash_x100") {
		t.Fatalf("registro em voo não pode carregar o ponto de queda: %s", raw)
	}
	tampered := rec.Clone()
	tampered.Flight.StartedAtUnixMs -= 5_000
	if err := env.eng.store.Save(tampered); !errors.Is(err, ErrImmutableOutcome) {
		t.Fatalf("reescrever a decolagem deveria falhar, obtido %v", err)
	}
	cancelled := rec.Clone()
	cancelled.State = StateCancelled
	if err := env.eng.store.Save(cancelled); !errors.Is(err, ErrInvalidTransition) {
		t.Fatalf("voo no ar não pode ser cancelado (re-sorteio), obtido %v", err)
	}

	env.at(rec, f.endsAtMs)
	env.eng.ResolveDueCrashFlights(context.Background())
	if err := env.eng.WithoutCrashFlight(crashTestSession, func() error { rotated = true; return nil }); err != nil || !rotated {
		t.Fatalf("rotação deveria ser liberada após o voo: %v", err)
	}
}

func TestCrashFlightSurvivesRestartAndVerifies(t *testing.T) {
	walPath := filepath.Join(t.TempDir(), "rounds.wal")
	env := newCrashEnv(t, walPath)
	rec, f := env.bet(t, "crash-restart-1", 1_000, 0)
	crashX100 := f.crashX100
	if err := env.eng.store.Close(); err != nil {
		t.Fatal(err)
	}

	env.eng = env.newEngine(t, walPath)
	adopted := env.eng.crash.get("crash-restart-1")
	if adopted == nil || adopted.crashX100 != crashX100 {
		t.Fatalf("voo deveria ser reconstruído do nonce comprometido com a mesma queda %d: %+v", crashX100, adopted)
	}
	env.at(rec, adopted.endsAtMs)
	out, err := env.eng.CashOutCrashRound(context.Background(), "crash-restart-1", crashTestSession, crashTestPlayer)
	if err != nil || out.State != StateSettled || out.Flight.Resolution != CrashResolutionCrash || out.Payout != 0 {
		t.Fatalf("pedido após a queda deveria liquidar como CRASHED: %+v %v", out, err)
	}

	revealed, _, err := env.rng.RotateSeed(crashTestSession, env.seedID, nil)
	if err != nil {
		t.Fatal(err)
	}
	if raw, _ := hex.DecodeString(revealed); len(raw) != 32 {
		t.Fatal("semente revelada inválida")
	}
	rep := verifier.Verify(model.NewDefaultRegistry(), verifier.VerifyInput{
		ServerSeedHex:          revealed,
		ExpectedServerSeedHash: out.ServerSeedHash,
		ClientSeed:             out.ClientSeed,
		Nonce:                  out.Nonce,
		ModelID:                out.ModelID,
		ModelVersion:           out.ModelVersion,
		ExpectedSpecDigest:     out.ModelSpecDigest,
		Stake:                  out.Stake,
		BetParams:              map[string]any{},
		ExpectedOutcome:        *out.Outcome,
		ExpectedPayout:         out.Payout,
	})
	if !rep.Valid {
		t.Fatalf("verificador independente deveria reproduzir o voo: %+v", rep)
	}
}

func TestPlayRoundRejectsDeferredCrashModel(t *testing.T) {
	env := newCrashEnv(t, "")
	_, err := env.eng.PlayRound(context.Background(), PlayRequest{
		RoundID: "crash-atomic-1", SessionID: crashTestSession, PlayerID: crashTestPlayer, ModelID: model.CrashModelID,
		SeedID: env.seedID, Stake: 1_000, BetParams: map[string]any{"cashout_x100": 200},
	})
	if !errors.Is(err, model.ErrInvalidParams) {
		t.Fatalf("crash não pode ser jogado pelo fluxo atômico, obtido %v", err)
	}
}
