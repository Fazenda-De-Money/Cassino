package model

import (
	"fmt"
	"math"
	"strings"

	"core-zero/internal/rng"
)

const plinkoRows = 8

// PlinkoModel implementa pirâmide binomial de 8 linhas (9 canaletas 0..8) com 3 níveis de risco (RTP 619/640).
type PlinkoModel struct {
	meta Metadata
}

func plinkoBinomialWeights() [plinkoRows + 1]int64 {
	return [plinkoRows + 1]int64{1, 8, 28, 56, 70, 56, 28, 8, 1}
}

func plinkoModeMultipliers(mode string) ([plinkoRows + 1]int64, bool) {
	switch mode {
	case "LOW":
		return [plinkoRows + 1]int64{550, 210, 110, 100, 42, 100, 110, 210, 550}, true
	case "MEDIUM":
		return [plinkoRows + 1]int64{1300, 300, 140, 85, 0, 85, 140, 300, 1300}, true
	case "HIGH":
		return [plinkoRows + 1]int64{2900, 450, 150, 30, 0, 30, 150, 450, 2900}, true
	default:
		return [plinkoRows + 1]int64{}, false
	}
}

// NewPlinkoModel instancia o modelo plinko v1.0.0.
func NewPlinkoModel() *PlinkoModel {
	comb := plinkoBinomialWeights()
	modeOrder := []string{"LOW", "MEDIUM", "HIGH"}

	paytable := make([]PaytableEntry, 0, len(modeOrder)*(plinkoRows+1))
	modes := make([]ModeAnalytics, 0, len(modeOrder))

	for _, mode := range modeOrder {
		mults, _ := plinkoModeMultipliers(mode)
		var er, er2, hits float64
		for k := 0; k <= plinkoRows; k++ {
			m := mults[k]
			p := float64(comb[k]) / 256.0
			r := float64(m) / 100.0
			er += p * r
			er2 += p * r * r
			if m > 0 {
				hits += p
			}
			paytable = append(paytable, PaytableEntry{
				RuleID:         fmt.Sprintf("%s_BUCKET_%d", mode, k),
				Description:    fmt.Sprintf("Plinko %s canaleta %d (%.2fx)", mode, k, r),
				ProbabilityNum: comb[k],
				ProbabilityDen: 256,
				MultiplierNum:  m,
				MultiplierDen:  100,
			})
		}
		variance := er2 - er*er
		modes = append(modes, ModeAnalytics{
			Mode:           mode,
			TheoreticalRTP: er,
			HouseEdge:      1.0 - er,
			Variance:       variance,
			StdDev:         math.Sqrt(variance),
			HitFrequency:   hits,
		})
	}

	meta := Metadata{
		ID:                  "plinko",
		Version:             "v1.0.0",
		Name:                "Plinko Esmeralda 8 Linhas",
		Description:         "Pirâmide binomial de 8 desvios (2^8 = 256 trajetórias em 9 canaletas) com 3 níveis de risco e RTP exato de 96,72%.",
		OutcomeSpaceSize:    256,
		DistributionSummary: "Binomial B(8, 1/2) sobre 9 canaletas {0..8} com 256 trajetórias equiprováveis",
		DefaultMode:         "MEDIUM",
		Paytable:            paytable,
		Modes:               modes,
	}
	meta.SpecDigest = computeSpecDigest(meta)
	return &PlinkoModel{meta: meta}
}

func (p *PlinkoModel) Identity() (string, string, string) {
	return p.meta.ID, p.meta.Version, p.meta.SpecDigest
}

func (p *PlinkoModel) Metadata() Metadata {
	return p.meta.Clone()
}

func (p *PlinkoModel) ValidateParams(params map[string]any) (ValidatedParams, error) {
	if err := checkAllowedKeys(params, "mode"); err != nil {
		return ValidatedParams{}, err
	}
	mode := p.meta.DefaultMode
	if rawMode, ok := params["mode"]; ok {
		modeStr, ok := rawMode.(string)
		if !ok {
			return ValidatedParams{}, fmt.Errorf("%w: mode must be string", ErrInvalidParams)
		}
		mode = strings.ToUpper(strings.TrimSpace(modeStr))
	}
	if _, ok := plinkoModeMultipliers(mode); !ok {
		return ValidatedParams{}, fmt.Errorf("%w: unsupported plinko mode %q", ErrInvalidParams, mode)
	}
	return ValidatedParams{Mode: mode}, nil
}

func (p *PlinkoModel) Evaluate(stream rng.Stream, params ValidatedParams) (Outcome, error) {
	mults, ok := plinkoModeMultipliers(params.Mode)
	if !ok {
		return Outcome{}, fmt.Errorf("%w: unsupported mode %q", ErrInvalidParams, params.Mode)
	}

	path := make([]string, plinkoRows)
	var sb strings.Builder
	sb.Grow(plinkoRows)
	bucket := 0
	for row := 0; row < plinkoRows; row++ {
		v, err := stream.Uint64n(2)
		if err != nil {
			return Outcome{}, err
		}
		if v >= 2 {
			return Outcome{}, ErrInvalidParams
		}
		if v == 1 {
			path[row] = "R"
			sb.WriteByte('R')
			bucket++
		} else {
			path[row] = "L"
			sb.WriteByte('L')
		}
	}

	multNum := mults[bucket]
	won := multNum > 0
	label := "NO_WIN"
	if won {
		label = fmt.Sprintf("%s_BUCKET_%d", params.Mode, bucket)
	}
	return Outcome{
		ModelID:       p.meta.ID,
		ModelVersion:  p.meta.Version,
		SpecDigest:    p.meta.SpecDigest,
		Mode:          params.Mode,
		Label:         label,
		Value:         fmt.Sprintf("%d:%s", bucket, sb.String()),
		Symbols:       path,
		Won:           won,
		MultiplierNum: multNum,
		MultiplierDen: 100,
		Draws:         stream.Draws(),
	}, nil
}
