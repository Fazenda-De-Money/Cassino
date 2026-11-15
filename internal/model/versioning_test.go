package model_test

import (
	"errors"
	"math"
	"testing"

	"core-zero/internal/model"
	"core-zero/internal/rng"
)

type experimentalCoinFlipV11 struct {
	inner *model.CoinFlipModel
	meta  model.Metadata
}

func newCoinFlipV11() *experimentalCoinFlipV11 {
	inner := model.NewCoinFlipModel()
	meta := inner.Metadata()
	meta.Version = "v1.1.0"
	meta.Paytable[0].MultiplierNum = 194
	rtp := 0.5 * 1.94
	variance := 0.5*1.94*1.94 - rtp*rtp
	meta.Modes[0].TheoreticalRTP = rtp
	meta.Modes[0].HouseEdge = 1.0 - rtp
	meta.Modes[0].Variance = variance
	meta.Modes[0].StdDev = math.Sqrt(variance)
	// SpecDigest diferente da v1.0.0 propositalmente para testar isolamento entre versões.
	meta.SpecDigest = "1111111111111111111111111111111111111111111111111111111111111111"
	return &experimentalCoinFlipV11{inner: inner, meta: meta}
}

func (c *experimentalCoinFlipV11) Identity() (string, string, string) {
	return c.meta.ID, c.meta.Version, c.meta.SpecDigest
}

func (c *experimentalCoinFlipV11) Metadata() model.Metadata {
	return c.meta.Clone()
}

func (c *experimentalCoinFlipV11) ValidateParams(p map[string]any) (model.ValidatedParams, error) {
	return c.inner.ValidateParams(p)
}

func (c *experimentalCoinFlipV11) Evaluate(stream rng.Stream, p model.ValidatedParams) (model.Outcome, error) {
	out, err := c.inner.Evaluate(stream, p)
	if err != nil {
		return out, err
	}
	out.ModelVersion = c.meta.Version
	out.SpecDigest = c.meta.SpecDigest
	if out.Won {
		out.MultiplierNum = 194
	}
	return out, nil
}

func TestRegistryGetPinnedAndVersionResolution(t *testing.T) {
	reg := model.NewRegistry()
	v10 := model.NewCoinFlipModel()
	v11 := newCoinFlipV11()
	if err := reg.Register(v10); err != nil {
		t.Fatal(err)
	}
	if err := reg.Register(v11); err != nil {
		t.Fatal(err)
	}
	reg.Freeze()

	vers := reg.Versions("coinflip")
	if len(vers) != 2 || vers[0] != "v1.0.0" || vers[1] != "v1.1.0" {
		t.Fatalf("versões inesperadas: %v", vers)
	}
	latest, err := reg.LatestVersion("coinflip")
	if err != nil || latest != "v1.1.0" {
		t.Fatalf("latest esperado v1.1.0, obtido %q (%v)", latest, err)
	}

	_, _, d10 := v10.Identity()
	_, _, d11 := v11.Identity()

	// GetPinned recusa versão vazia e digest divergente.
	if _, err := reg.GetPinned("coinflip", "", d10); !errors.Is(err, model.ErrModelVersionMismatch) {
		t.Fatalf("versão vazia deveria retornar ErrModelVersionMismatch, obtido %v", err)
	}
	if _, err := reg.GetPinned("coinflip", "v1.0.0", d11); !errors.Is(err, model.ErrSpecDigestMismatch) {
		t.Fatalf("digest de outra versão deveria retornar ErrSpecDigestMismatch, obtido %v", err)
	}

	pinned, err := reg.GetPinned("coinflip", "v1.0.0", d10)
	if err != nil {
		t.Fatalf("GetPinned v1.0.0 falhou: %v", err)
	}
	_, gotVer, _ := pinned.Identity()
	if gotVer != "v1.0.0" {
		t.Fatalf("GetPinned retornou versão errada: %s", gotVer)
	}
}
