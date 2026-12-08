package mathsdk_test

import (
	"os"
	"path/filepath"
	"strings"
	"testing"

	"core-zero/internal/mathsdk"
	"core-zero/internal/model"
	"core-zero/internal/rng"
)

func TestVerifyModelPurity_AllModelsPass(t *testing.T) {
	reg := model.NewDefaultRegistry()
	cases := []struct {
		id     string
		params map[string]any
		nonce  uint64
	}{
		{"coinflip", map[string]any{"choice": "CARA"}, 1},
		{"dice", map[string]any{"mode": "EXACT", "target": 6}, 2},
		{"roulette_eu", map[string]any{"mode": "RED"}, 3},
		{"slots_3x1", map[string]any{}, 4},
		{"plinko", map[string]any{"mode": "MEDIUM"}, 5},
		{"limbo", map[string]any{"mode": "TARGET_4X"}, 6},
		{"crash", map[string]any{"cashout_x100": 250}, 7},
	}

	for _, tc := range cases {
		m, err := reg.Get(tc.id, "v1.0.0")
		if err != nil {
			t.Fatal(err)
		}
		rep := mathsdk.VerifyModelPurity(m, func() (rng.Stream, error) {
			return mustDetStream(t, tc.nonce), nil
		}, tc.params)
		if !rep.Passed {
			t.Fatalf("modelo %s reprovado no Purity Gate: %+v", tc.id, rep)
		}
	}

	violations, err := mathsdk.CheckSourcePurity("../model")
	if err != nil {
		t.Fatalf("CheckSourcePurity(../model) falhou: %v", err)
	}
	if len(violations) != 0 {
		t.Fatalf("internal/model apresentou violações inesperadas de pureza: %v", violations)
	}
}

type tamperedDigestModel struct {
	inner model.MathModel
}

func (m tamperedDigestModel) Identity() (string, string, string) {
	return m.inner.Identity()
}

func (m tamperedDigestModel) Metadata() model.Metadata {
	meta := m.inner.Metadata()
	meta.Paytable[0].MultiplierNum = 99999 // alteração não refletida no SpecDigest declarado
	return meta
}

func (m tamperedDigestModel) ValidateParams(params map[string]any) (model.ValidatedParams, error) {
	return m.inner.ValidateParams(params)
}

func (m tamperedDigestModel) Evaluate(stream rng.Stream, params model.ValidatedParams) (model.Outcome, error) {
	return m.inner.Evaluate(stream, params)
}

type statefulImpureModel struct {
	inner model.MathModel
	calls int
}

func (m *statefulImpureModel) Identity() (string, string, string) {
	return m.inner.Identity()
}

func (m *statefulImpureModel) Metadata() model.Metadata {
	return m.inner.Metadata()
}

func (m *statefulImpureModel) ValidateParams(params map[string]any) (model.ValidatedParams, error) {
	return m.inner.ValidateParams(params)
}

func (m *statefulImpureModel) Evaluate(stream rng.Stream, params model.ValidatedParams) (model.Outcome, error) {
	m.calls++
	out, err := m.inner.Evaluate(stream, params)
	if err != nil {
		return out, err
	}
	if m.calls%2 == 0 {
		out.Won = !out.Won // estado oculto altera segunda chamada com mesmo stream
	}
	return out, nil
}

func TestPurityGateDetectsTamperingAndStatefulness(t *testing.T) {
	reg := model.NewDefaultRegistry()
	coin, err := reg.Get("coinflip", "v1.0.0")
	if err != nil {
		t.Fatal(err)
	}

	repTampered := mathsdk.VerifyModelPurity(tamperedDigestModel{inner: coin}, func() (rng.Stream, error) {
		return mustDetStream(t, 20), nil
	}, map[string]any{"choice": "CARA"})
	if repTampered.Passed || repTampered.SpecDigestValid {
		t.Fatalf("Purity Gate deveria reprovar SpecDigest adulterado: %+v", repTampered)
	}

	repStateful := mathsdk.VerifyModelPurity(&statefulImpureModel{inner: coin}, func() (rng.Stream, error) {
		return mustDetStream(t, 21), nil
	}, map[string]any{"choice": "CARA"})
	if repStateful.Passed || repStateful.DeterministicReplay {
		t.Fatalf("Purity Gate deveria reprovar modelo stateful não-determinístico: %+v", repStateful)
	}
}

func TestCheckSourcePurityRejectsForbiddenImportsAndGlobalState(t *testing.T) {
	dir := t.TempDir()
	// Construção concatenada evita falso-positivo do Semgrep sobre este fixture negativo sintético.
	impMathRand := `math/` + `rand`
	impDetRNG := `core-zero/internal/rng/` + `detrng`
	src := "package fakeimpure\n\nimport (\n" +
		"\t\"time\"\n" +
		"\t\"net/http\"\n" +
		"\t\"" + impMathRand + "\"\n" +
		"\t\"" + impDetRNG + "\"\n" +
		")\n\nvar counter int\n\nfunc Bad() int {\n" +
		"\t_ = time.Now()\n\t_ = http.StatusOK\n\t_ = rand.Intn(2)\n\tcounter++\n\treturn counter\n}\n"

	target := filepath.Join(dir, "impure.go")
	if err := os.WriteFile(target, []byte(src), 0o600); err != nil {
		t.Fatal(err)
	}

	violations, err := mathsdk.CheckSourcePurity(dir)
	if err != nil {
		t.Fatalf("CheckSourcePurity falhou: %v", err)
	}
	if len(violations) < 5 {
		t.Fatalf("esperado >= 5 violações (4 imports + 1 mutação global), obtido %v", violations)
	}
	joined := strings.Join(violations, "\n")
	for _, want := range []string{"time", "net/http", impMathRand, impDetRNG, "counter"} {
		if !strings.Contains(joined, want) {
			t.Fatalf("violação esperada %q não encontrada em:\n%s", want, joined)
		}
	}
}
