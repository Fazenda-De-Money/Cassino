package mathsdk_test

import (
	"errors"
	"math"
	"reflect"
	"testing"

	"core-zero/internal/mathsdk"
	"core-zero/internal/model"
	"core-zero/internal/rng"
	"core-zero/internal/rng/detrng"
)

const testVectorSeed = "000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f"

func TestCatalogAndModelContracts(t *testing.T) {
	reg := model.NewDefaultRegistry()
	specs, err := mathsdk.Catalog(reg)
	if err != nil {
		t.Fatalf("Catalog falhou: %v", err)
	}
	if len(specs) != 7 {
		t.Fatalf("esperado 7 modelos no catálogo, obtido %d", len(specs))
	}

	seen := map[string]mathsdk.ModelSpec{}
	for _, s := range specs {
		seen[s.ModelID] = s
		if !s.ExperimentalOnly || !s.RenderHints.ExperimentalOnly {
			t.Fatalf("modelo %s deve estar marcado como experimental_only=true", s.ModelID)
		}
		if s.RenderHints.Currency != model.Currency {
			t.Fatalf("moeda inesperada para %s: %s", s.ModelID, s.RenderHints.Currency)
		}
		if s.ParamSchema.AllowUnknownKeys {
			t.Fatalf("modelo %s deve negar chaves desconhecidas", s.ModelID)
		}
		if len(s.SpecDigest) != 64 {
			t.Fatalf("spec_digest inválido para %s: %q", s.ModelID, s.SpecDigest)
		}
		if raw, err := s.CanonicalJSON(); err != nil || len(raw) == 0 {
			t.Fatalf("CanonicalJSON falhou para %s: %v", s.ModelID, err)
		}
		for _, m := range s.Modes {
			if math.Abs((m.TheoreticalRTP+m.HouseEdge)-1.0) > 1e-12 {
				t.Fatalf("%s/%s RTP+HouseEdge != 1", s.ModelID, m.Mode)
			}
			if math.Abs(m.ExpectedValuePerUnit-m.TheoreticalRTP) > 1e-12 {
				t.Fatalf("%s/%s ExpectedValuePerUnit divergente", s.ModelID, m.Mode)
			}
		}
	}

	if !seen["coinflip"].DeclaredDistribution.PartitionsSpace || seen["coinflip"].DeclaredDistribution.PaytableSumRat != "1" {
		t.Fatalf("coinflip deve particionar exatamente soma=1")
	}
	if !seen["slots_3x1"].DeclaredDistribution.PartitionsSpace || seen["slots_3x1"].DeclaredDistribution.PaytableSumRat != "1" {
		t.Fatalf("slots_3x1 deve particionar exatamente soma=1")
	}
	if len(seen["roulette_eu"].Modes) != 8 {
		t.Fatalf("roulette_eu deve expor 8 modos, obtido %d", len(seen["roulette_eu"].Modes))
	}
	crash := seen["crash"]
	if crash.RenderHints.RendererKind != "crash_curve" || len(crash.ParamSchema.Fields) != 1 || crash.ParamSchema.Fields[0].Name != "cashout_x100" {
		t.Fatalf("crash deve expor renderer crash_curve e somente cashout_x100: %+v", crash.ParamSchema)
	}
	for _, m := range crash.Modes {
		if m.TheoreticalRTP > 0.96+1e-12 {
			t.Fatalf("crash/%s acima de 96%%: %.6f", m.Mode, m.TheoreticalRTP)
		}
	}
	if _, err := mathsdk.FindModelSpec(reg, "dice", "v1.0.0"); err != nil {
		t.Fatalf("FindModelSpec falhou: %v", err)
	}
}

func TestBlindMathRejectsOperationalAndOutcomeInputs(t *testing.T) {
	reg := model.NewDefaultRegistry()
	coin, err := reg.Get("coinflip", "v1.0.0")
	if err != nil {
		t.Fatal(err)
	}

	operationalKeys := []string{
		"player_id", "user_id", "session_id", "balance", "available_balance",
		"wallet_id", "stake", "loss_streak", "win_streak", "vip_tier", "behavior_profile",
	}
	for _, k := range operationalKeys {
		_, _, err := mathsdk.EvaluateBlind(coin, mustDetStream(t, 1), map[string]any{
			"choice": "CARA",
			k:        "malicious_context",
		})
		if !errors.Is(err, mathsdk.ErrForbiddenOperationalInput) {
			t.Fatalf("chave operacional %q deveria falhar com ErrForbiddenOperationalInput, obtido %v", k, err)
		}
	}

	injectionKeys := []string{
		"outcome", "result", "payout", "multiplier", "force_win", "rtp_override", "server_seed",
	}
	for _, k := range injectionKeys {
		_, _, err := mathsdk.EvaluateBlind(coin, mustDetStream(t, 2), map[string]any{
			"choice": "CARA",
			k:        999,
		})
		if !errors.Is(err, mathsdk.ErrForbiddenOutcomeInjection) {
			t.Fatalf("chave de injeção %q deveria falhar com ErrForbiddenOutcomeInjection, obtido %v", k, err)
		}
	}
}

func TestBlindMathIndependenceAcrossExternalContexts(t *testing.T) {
	reg := model.NewDefaultRegistry()
	cases := []struct {
		modelID string
		params  map[string]any
		nonce   uint64
	}{
		{"coinflip", map[string]any{"choice": "CARA"}, 10},
		{"dice", map[string]any{"mode": "EXACT", "target": 6}, 11},
		{"roulette_eu", map[string]any{"mode": "STRAIGHT", "number": 17}, 12},
		{"slots_3x1", map[string]any{}, 13},
		{"plinko", map[string]any{"mode": "MEDIUM"}, 14},
		{"limbo", map[string]any{"mode": "TARGET_4X"}, 15},
		{"crash", map[string]any{"cashout_x100": 250}, 16},
	}

	// Contextos operacionais distintos simulam que o orquestrador conhece jogador/saldo/histórico,
	// mas o modelo matemático recebe estritamente apenas a entrada matemática sanitizada.
	externalProfiles := []struct {
		playerID string
		balance  int64
		streak   int
	}{
		{"vip_highroller", 9_000_000_00, 12},
		{"new_player_low", 100, -15},
		{"zero_streak", 50_000, 0},
	}

	for _, tc := range cases {
		m, err := reg.Get(tc.modelID, "v1.0.0")
		if err != nil {
			t.Fatal(err)
		}
		var baseline model.Outcome
		for idx, prof := range externalProfiles {
			_ = prof // propositalmente nunca repassado ao MathModel
			out, _, err := mathsdk.EvaluateBlind(m, mustDetStream(t, tc.nonce), tc.params)
			if err != nil {
				t.Fatalf("%s falhou: %v", tc.modelID, err)
			}
			if idx == 0 {
				baseline = out
			} else if !reflect.DeepEqual(baseline, out) {
				t.Fatalf("Blind Math violado em %s para perfil %+v", tc.modelID, prof)
			}
		}
	}
}

func mustDetStream(t *testing.T, nonce uint64) rng.Stream {
	t.Helper()
	s, err := detrng.NewDeterministicStream(testVectorSeed, "blind-math-test", nonce)
	if err != nil {
		t.Fatal(err)
	}
	return s
}
