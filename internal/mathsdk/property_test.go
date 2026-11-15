package mathsdk_test

import (
	"reflect"
	"testing"
	"testing/quick"

	"core-zero/internal/mathsdk"
	"core-zero/internal/model"
	"core-zero/internal/rng"
	"core-zero/internal/rng/detrng"
)

func TestProperties_ModelContractsPayoutsAndBlindMath(t *testing.T) {
	reg := model.NewDefaultRegistry()
	cfg := &quick.Config{MaxCount: 150}

	// 1. Propriedade: ComputePayout é não-negativo e exato para stakes válidos e múltiplos válidos.
	if err := quick.Check(func(credits uint16, nonce uint16, choiceIdx uint8) bool {
		stake := (int64(credits%1000) + 1) * model.MinorUnitsPerCredit
		choice := "CARA"
		if choiceIdx%2 == 1 {
			choice = "COROA"
		}
		m, err := reg.Get("coinflip", "v1.0.0")
		if err != nil {
			return false
		}
		n := uint64(nonce) + 1
		s1, err := detrng.NewDeterministicStream(testVectorSeed, "prop-go", n)
		if err != nil {
			return false
		}
		s2, err := detrng.NewDeterministicStream(testVectorSeed, "prop-go", n)
		if err != nil {
			return false
		}
		out1, _, err1 := mathsdk.EvaluateBlind(m, s1, map[string]any{"choice": choice})
		out2, _, err2 := mathsdk.EvaluateBlind(m, s2, map[string]any{"choice": choice})
		if err1 != nil || err2 != nil || !reflect.DeepEqual(out1, out2) {
			return false
		}
		payout, err := model.ComputePayout(stake, out1.MultiplierNum, out1.MultiplierDen)
		if err != nil || payout < 0 {
			return false
		}
		if out1.Won && payout == 0 {
			return false
		}
		if !out1.Won && payout != 0 {
			return false
		}
		return true
	}, cfg); err != nil {
		t.Fatalf("propriedade coinflip/payout falhou: %v", err)
	}

	// 2. Propriedade: HMACStream.Uint64n nunca viola [0, bound) e registra DrawRecord consistente.
	if err := quick.Check(func(boundRaw uint16, nonce uint16) bool {
		bound := uint64(boundRaw%200) + 1
		s, err := detrng.NewDeterministicStream(testVectorSeed, "prop-bound", uint64(nonce)+1)
		if err != nil {
			return false
		}
		val, err := s.Uint64n(bound)
		if err != nil || val >= bound {
			return false
		}
		draws := s.Draws()
		return len(draws) == 1 && draws[0].Bound == bound && draws[0].Value == val
	}, cfg); err != nil {
		t.Fatalf("propriedade Uint64n bound falhou: %v", err)
	}

	// 3. Propriedade: ComputeCanonicalSpecDigest é idempotente e igual ao digest dos modelos registrados.
	for _, specMeta := range reg.List() {
		d1, err := mathsdk.ComputeCanonicalSpecDigest(specMeta)
		if err != nil || d1 != specMeta.SpecDigest {
			t.Fatalf("SpecDigest inconsistente para %s: %s != %s (%v)", specMeta.ID, d1, specMeta.SpecDigest, err)
		}
	}

	// 4. Propriedade: RNG Rejections/bounds inválidos sempre falham fechado.
	s, _ := rng.NewHMACStream(make([]byte, 32), "c", 1)
	if _, err := s.Uint64n(0); err == nil {
		t.Fatal("Uint64n(0) deveria falhar fechado")
	}
}
