package model_test

import (
	"errors"
	"math"
	"testing"

	"core-zero/internal/model"
	"core-zero/internal/rng"
)

// fixedStream permite enumerar exaustivamente todos os pontos do espaço amostral de um modelo.
type fixedStream struct {
	values []uint64
	pos    int
	draws  []rng.DrawRecord
}

func (f *fixedStream) Uint64n(bound uint64) (uint64, error) {
	v := f.values[f.pos]
	if v >= bound {
		return 0, errors.New("fixed value out of bound")
	}
	f.draws = append(f.draws, rng.DrawRecord{Index: f.pos, Bound: bound, Value: v})
	f.pos++
	return v, nil
}

func (f *fixedStream) Draws() []rng.DrawRecord {
	out := make([]rng.DrawRecord, len(f.draws))
	copy(out, f.draws)
	return out
}

func assertClose(t *testing.T, name string, got, want float64) {
	t.Helper()
	if math.Abs(got-want) > 1e-12 {
		t.Fatalf("%s mismatch: got %.15f, want %.15f (diff=%.3e)", name, got, want, math.Abs(got-want))
	}
}

func TestExhaustiveModelsParity(t *testing.T) {
	reg := model.NewDefaultRegistry()

	// 1. Coinflip (2 estados)
	t.Run("coinflip", func(t *testing.T) {
		m, err := reg.Get("coinflip", "v1.0.0")
		if err != nil {
			t.Fatal(err)
		}
		p, err := m.ValidateParams(map[string]any{"choice": "CARA"})
		if err != nil {
			t.Fatal(err)
		}
		var er, er2, hits float64
		for i := uint64(0); i < 2; i++ {
			out, err := m.Evaluate(&fixedStream{values: []uint64{i}}, p)
			if err != nil {
				t.Fatal(err)
			}
			r := float64(out.MultiplierNum) / float64(out.MultiplierDen)
			er += r / 2.0
			er2 += r * r / 2.0
			if out.Won {
				hits += 1.0 / 2.0
			}
		}
		a := m.Metadata().Modes[0]
		assertClose(t, "coinflip RTP", er, a.TheoreticalRTP)
		assertClose(t, "coinflip Var", er2-er*er, a.Variance)
		assertClose(t, "coinflip HitFreq", hits, a.HitFrequency)
	})

	// 2. Dice (6 estados x todos os modos)
	t.Run("dice", func(t *testing.T) {
		m, err := reg.Get("dice", "v1.0.0")
		if err != nil {
			t.Fatal(err)
		}
		modes := m.Metadata().Modes
		for _, ma := range modes {
			raw := map[string]any{"mode": ma.Mode}
			if ma.Mode == "EXACT" {
				raw["target"] = 6
			}
			p, err := m.ValidateParams(raw)
			if err != nil {
				t.Fatalf("mode %s validate failed: %v", ma.Mode, err)
			}
			var er, er2, hits float64
			for i := uint64(0); i < 6; i++ {
				out, err := m.Evaluate(&fixedStream{values: []uint64{i}}, p)
				if err != nil {
					t.Fatal(err)
				}
				r := float64(out.MultiplierNum) / float64(out.MultiplierDen)
				er += r / 6.0
				er2 += r * r / 6.0
				if out.Won {
					hits += 1.0 / 6.0
				}
			}
			assertClose(t, "dice "+ma.Mode+" RTP", er, ma.TheoreticalRTP)
			assertClose(t, "dice "+ma.Mode+" Var", er2-er*er, ma.Variance)
			assertClose(t, "dice "+ma.Mode+" HitFreq", hits, ma.HitFrequency)
		}
	})

	// 3. Roulette EU (37 estados x todos os modos)
	t.Run("roulette_eu", func(t *testing.T) {
		m, err := reg.Get("roulette_eu", "v1.0.0")
		if err != nil {
			t.Fatal(err)
		}
		for _, ma := range m.Metadata().Modes {
			raw := map[string]any{"mode": ma.Mode}
			if ma.Mode == "STRAIGHT" {
				raw["number"] = 17
			}
			p, err := m.ValidateParams(raw)
			if err != nil {
				t.Fatalf("mode %s validate failed: %v", ma.Mode, err)
			}
			var er, er2, hits float64
			for i := uint64(0); i < 37; i++ {
				out, err := m.Evaluate(&fixedStream{values: []uint64{i}}, p)
				if err != nil {
					t.Fatal(err)
				}
				r := float64(out.MultiplierNum) / float64(out.MultiplierDen)
				er += r / 37.0
				er2 += r * r / 37.0
				if out.Won {
					hits += 1.0 / 37.0
				}
			}
			assertClose(t, "roulette "+ma.Mode+" RTP", er, ma.TheoreticalRTP)
			assertClose(t, "roulette "+ma.Mode+" Var", er2-er*er, ma.Variance)
			assertClose(t, "roulette "+ma.Mode+" HitFreq", hits, ma.HitFrequency)
		}
	})

	// 4. Slots 3x1 (32^3 = 32768 combinações)
	t.Run("slots_3x1", func(t *testing.T) {
		m, err := reg.Get("slots_3x1", "v1.0.0")
		if err != nil {
			t.Fatal(err)
		}
		p, err := m.ValidateParams(map[string]any{})
		if err != nil {
			t.Fatal(err)
		}
		tierCounts := make(map[string]int64)
		var er, er2, hits float64
		const total = 32768.0
		for i := uint64(0); i < 32; i++ {
			for j := uint64(0); j < 32; j++ {
				for k := uint64(0); k < 32; k++ {
					out, err := m.Evaluate(&fixedStream{values: []uint64{i, j, k}}, p)
					if err != nil {
						t.Fatal(err)
					}
					tierCounts[out.Label]++
					r := float64(out.MultiplierNum) / float64(out.MultiplierDen)
					er += r / total
					er2 += r * r / total
					if out.Won {
						hits += 1.0 / total
					}
				}
			}
		}
		meta := m.Metadata()
		for _, pt := range meta.Paytable {
			if tierCounts[pt.RuleID] != pt.ProbabilityNum {
				t.Fatalf("tier %s count mismatch: got %d, want %d", pt.RuleID, tierCounts[pt.RuleID], pt.ProbabilityNum)
			}
		}
		a := meta.Modes[0]
		assertClose(t, "slots RTP", er, a.TheoreticalRTP)
		assertClose(t, "slots Var", er2-er*er, a.Variance)
		assertClose(t, "slots HitFreq", hits, a.HitFrequency)
	})

	// 5. Plinko (256 trajetórias x 3 modos)
	t.Run("plinko", func(t *testing.T) {
		m, err := reg.Get("plinko", "v1.0.0")
		if err != nil {
			t.Fatal(err)
		}
		_, _, digest := m.Identity()
		if digest != "38148e5e48772a16b3e61bf5695e7aba6a1b41746cd1a16c9414b2316377529b" {
			t.Fatalf("plinko digest mismatch: %s", digest)
		}
		for _, ma := range m.Metadata().Modes {
			p, err := m.ValidateParams(map[string]any{"mode": ma.Mode})
			if err != nil {
				t.Fatalf("plinko validate %s failed: %v", ma.Mode, err)
			}
			var er, er2, hits float64
			for mask := 0; mask < 256; mask++ {
				vals := make([]uint64, 8)
				for row := 0; row < 8; row++ {
					vals[row] = uint64((mask >> row) & 1)
				}
				out, err := m.Evaluate(&fixedStream{values: vals}, p)
				if err != nil {
					t.Fatal(err)
				}
				r := float64(out.MultiplierNum) / float64(out.MultiplierDen)
				er += r / 256.0
				er2 += r * r / 256.0
				if out.Won {
					hits += 1.0 / 256.0
				}
			}
			assertClose(t, "plinko RTP "+ma.Mode, er, ma.TheoreticalRTP)
			assertClose(t, "plinko Var "+ma.Mode, er2-er*er, ma.Variance)
			assertClose(t, "plinko HitFreq "+ma.Mode, hits, ma.HitFrequency)
		}
	})

	// 6. Limbo (10.000 estados x 5 modos)
	t.Run("limbo", func(t *testing.T) {
		m, err := reg.Get("limbo", "v1.0.0")
		if err != nil {
			t.Fatal(err)
		}
		_, _, digest := m.Identity()
		if digest != "b145a7f3886c07df0c7fba3e4093c64bbbf33c88a3d6b49f3ef56c5ba0af79cb" {
			t.Fatalf("limbo digest mismatch: %s", digest)
		}
		for _, ma := range m.Metadata().Modes {
			p, err := m.ValidateParams(map[string]any{"mode": ma.Mode})
			if err != nil {
				t.Fatalf("limbo validate %s failed: %v", ma.Mode, err)
			}
			var er, er2, hits float64
			for roll := uint64(0); roll < 10000; roll++ {
				out, err := m.Evaluate(&fixedStream{values: []uint64{roll}}, p)
				if err != nil {
					t.Fatal(err)
				}
				r := float64(out.MultiplierNum) / float64(out.MultiplierDen)
				er += r / 10000.0
				er2 += r * r / 10000.0
				if out.Won {
					hits += 1.0 / 10000.0
				}
			}
			assertClose(t, "limbo RTP "+ma.Mode, er, ma.TheoreticalRTP)
			assertClose(t, "limbo Var "+ma.Mode, er2-er*er, ma.Variance)
			assertClose(t, "limbo HitFreq "+ma.Mode, hits, ma.HitFrequency)
		}
	})
}

func TestRegistryImmutabilityAndParamGuards(t *testing.T) {
	reg := model.NewDefaultRegistry()
	if !reg.IsFrozen() {
		t.Fatal("default registry must be frozen")
	}
	if err := reg.Register(model.NewCoinFlipModel()); !errors.Is(err, model.ErrRegistryFrozen) {
		t.Fatalf("expected ErrRegistryFrozen, got %v", err)
	}

	// Mutar metadado retornado não pode afetar o registro (RTS 7D)
	m, _ := reg.Get("slots_3x1", "v1.0.0")
	metaCopy := m.Metadata()
	metaCopy.Paytable[0].MultiplierNum = 99999999
	metaFresh := m.Metadata()
	if metaFresh.Paytable[0].MultiplierNum != 80000 {
		t.Fatal("metadata mutation leaked into model!")
	}

	// Parâmetros manipulados devem ser rejeitados
	if _, err := m.ValidateParams(map[string]any{"rtp": 0.99}); !errors.Is(err, model.ErrInvalidParams) {
		t.Fatalf("expected ErrInvalidParams for forged key, got %v", err)
	}
	if err := model.ValidateStake(-100); !errors.Is(err, model.ErrInvalidStake) {
		t.Fatalf("expected ErrInvalidStake for negative stake, got %v", err)
	}
	if err := model.ValidateStake(150); !errors.Is(err, model.ErrInvalidStake) {
		t.Fatalf("expected ErrInvalidStake for non-multiple stake, got %v", err)
	}
}

func BenchmarkMath_CoinFlip(b *testing.B) {
	m := model.NewCoinFlipModel()
	p, _ := m.ValidateParams(map[string]any{"choice": "CARA"})
	fs := &fixedStream{values: []uint64{0}, draws: make([]rng.DrawRecord, 0, 1)}
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		fs.pos = 0
		fs.draws = fs.draws[:0]
		if _, err := m.Evaluate(fs, p); err != nil {
			b.Fatal(err)
		}
	}
}

func BenchmarkMath_Dice(b *testing.B) {
	m := model.NewDiceModel()
	p, _ := m.ValidateParams(map[string]any{"mode": "EXACT", "target": 6})
	fs := &fixedStream{values: []uint64{5}, draws: make([]rng.DrawRecord, 0, 1)}
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		fs.pos = 0
		fs.draws = fs.draws[:0]
		if _, err := m.Evaluate(fs, p); err != nil {
			b.Fatal(err)
		}
	}
}

func BenchmarkMath_RouletteEU(b *testing.B) {
	m := model.NewRouletteModel()
	p, _ := m.ValidateParams(map[string]any{"mode": "STRAIGHT", "number": 17})
	fs := &fixedStream{values: []uint64{17}, draws: make([]rng.DrawRecord, 0, 1)}
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		fs.pos = 0
		fs.draws = fs.draws[:0]
		if _, err := m.Evaluate(fs, p); err != nil {
			b.Fatal(err)
		}
	}
}

func BenchmarkMath_Slots3x1(b *testing.B) {
	m := model.NewSlotsModel()
	p, _ := m.ValidateParams(map[string]any{})
	fs := &fixedStream{values: []uint64{0, 1, 2}, draws: make([]rng.DrawRecord, 0, 3)}
	b.ResetTimer()
	for i := 0; i < b.N; i++ {
		fs.pos = 0
		fs.draws = fs.draws[:0]
		if _, err := m.Evaluate(fs, p); err != nil {
			b.Fatal(err)
		}
	}
}
