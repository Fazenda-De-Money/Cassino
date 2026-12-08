package model_test

import (
	"errors"
	"testing"

	"core-zero/internal/model"
)

// TestCrashModelExhaustiveDistribution enumera os 10.000 estados e prova que, para TODO alvo de cash-out
// entre 1.01x e o teto, a sobrevivência declarada bate com a contagem real e o retorno esperado fica <= 96%,
// e que o ponto de queda é exatamente o resultado do Limbo para o mesmo sorteio.
func TestCrashModelExhaustiveDistribution(t *testing.T) {
	const space = 10_000
	hist := make([]int64, model.CrashMaxX100+2)
	for roll := uint64(0); roll < space; roll++ {
		c := model.ComputeCrashPointX100(roll)
		if c != model.ComputeLimboResultX100(int(roll)) {
			t.Fatalf("roll %d: queda %d diverge do Limbo %d", roll, c, model.ComputeLimboResultX100(int(roll)))
		}
		if c != 100 && (c < model.CrashMinCashoutX100 || c > model.CrashMaxX100) {
			t.Fatalf("roll %d gerou ponto de queda fora do domínio: %d", roll, c)
		}
		hist[c]++
	}
	var survive int64
	for target := model.CrashMaxX100; target >= model.CrashMinCashoutX100; target-- {
		survive += hist[target]
		if want := model.CrashSurvivalCount(target); survive != want {
			t.Fatalf("alvo %d: sobrevivência enumerada %d != declarada %d", target, survive, want)
		}
		if target*survive > 96*space { // (target/100)·(survive/space) <= 0,96
			t.Fatalf("alvo %d: retorno esperado acima de 96%% (%d estados)", target, survive)
		}
	}
	if instant := hist[100]; instant != space-model.CrashSurvivalCount(model.CrashMinCashoutX100) || instant != 496 {
		t.Fatalf("queda imediata em 1.00x esperada em 496 estados, obtido %d", instant)
	}
	if hist[model.CrashMaxX100] != 1 {
		t.Fatalf("teto de 9600x esperado em 1 estado, obtido %d", hist[model.CrashMaxX100])
	}
}

func TestCrashModelParamsAndOutcome(t *testing.T) {
	reg := model.NewDefaultRegistry()
	m, err := reg.Get(model.CrashModelID, model.CrashModelVersion)
	if err != nil {
		t.Fatal(err)
	}

	hold, err := m.ValidateParams(map[string]any{})
	if err != nil || hold.Mode != "NO_CASHOUT" {
		t.Fatalf("sem cash-out deveria validar como NO_CASHOUT: %+v %v", hold, err)
	}
	out, err := m.Evaluate(&fixedStream{values: []uint64{0}}, hold)
	if err != nil || out.Won || out.Label != "CRASH" || out.Value != "0:960000:0" || out.MultiplierNum != 0 {
		t.Fatalf("voo sem cash-out deve perder mesmo no teto: %+v %v", out, err)
	}

	// roll 3199 => floor(960000/3200) = 300 (queda em 3.00x)
	cases := []struct {
		cashout float64
		won     bool
	}{{250, true}, {300, true}, {301, false}, {101, true}}
	for _, c := range cases {
		p, err := m.ValidateParams(map[string]any{"cashout_x100": c.cashout})
		if err != nil {
			t.Fatal(err)
		}
		out, err := m.Evaluate(&fixedStream{values: []uint64{3199}}, p)
		if err != nil {
			t.Fatal(err)
		}
		if out.Won != c.won {
			t.Fatalf("cash-out %.0f contra queda 300: won=%v, esperado %v", c.cashout, out.Won, c.won)
		}
		payout, err := model.ComputePayout(1000, out.MultiplierNum, out.MultiplierDen)
		if err != nil {
			t.Fatal(err)
		}
		if c.won && payout != int64(c.cashout)*10 || !c.won && payout != 0 {
			t.Fatalf("payout inesperado para cash-out %.0f: %d", c.cashout, payout)
		}
		roll, crashX100, cashoutX100, err := model.ParseCrashValue(out.Value)
		if err != nil || roll != 3199 || crashX100 != 300 || cashoutX100 != int64(c.cashout) {
			t.Fatalf("Value inconsistente %q: %d %d %d %v", out.Value, roll, crashX100, cashoutX100, err)
		}
	}

	bad := []map[string]any{
		{"cashout_x100": 100},
		{"cashout_x100": model.CrashMaxX100 + 1},
		{"cashout_x100": 150.5},
		{"cashout_x100": "200"},
		{"cashout_x100": 200, "mode": "CASHOUT"},
		{"multiplier": 200},
	}
	for _, params := range bad {
		if _, err := m.ValidateParams(params); !errors.Is(err, model.ErrInvalidParams) {
			t.Fatalf("parâmetros %v deveriam ser rejeitados, obtido %v", params, err)
		}
	}
	if _, _, _, err := model.ParseCrashValue("0:999:0"); !errors.Is(err, model.ErrInvalidCrashValue) {
		t.Fatalf("ponto de queda adulterado deveria ser rejeitado: %v", err)
	}
}
