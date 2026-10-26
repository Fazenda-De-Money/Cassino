package model

import (
	"fmt"
	"math"
	"strings"

	"core-zero/internal/rng"
)

var rouletteRedSet = map[int]bool{
	1: true, 3: true, 5: true, 7: true, 9: true, 12: true,
	14: true, 16: true, 18: true, 19: true, 21: true, 23: true,
	25: true, 27: true, 30: true, 32: true, 34: true, 36: true,
}

// RouletteColor retorna a cor oficial da roleta europeia para 0..36.
func RouletteColor(n int) string {
	if n == 0 {
		return "GREEN"
	}
	if rouletteRedSet[n] {
		return "RED"
	}
	return "BLACK"
}

// RouletteModel implementa a roleta europeia single-zero (0..36, RTP = 36/37 ≈ 97.2973%).
type RouletteModel struct {
	meta Metadata
}

// NewRouletteModel instancia o modelo roulette_eu v1.0.0.
func NewRouletteModel() *RouletteModel {
	analytics := func(mode string, p, m float64) ModeAnalytics {
		rtp := p * m
		variance := p*m*m - rtp*rtp
		return ModeAnalytics{
			Mode:           mode,
			TheoreticalRTP: rtp,
			HouseEdge:      1.0 - rtp,
			Variance:       variance,
			StdDev:         math.Sqrt(variance),
			HitFrequency:   p,
		}
	}

	meta := Metadata{
		ID:                  "roulette_eu",
		Version:             "v1.0.0",
		Name:                "Roleta Europeia Experimental",
		Description:         "Roleta europeia single-zero uniforme em 37 casas (0..36) com RTP teórico exato 36/37.",
		OutcomeSpaceSize:    37,
		DistributionSummary: "Uniforme discreta em {0..36} (18 RED, 18 BLACK, 1 GREEN)",
		DefaultMode:         "STRAIGHT",
		Paytable: []PaytableEntry{
			{
				RuleID:         "STRAIGHT",
				Description:    "Número pleno (0..36)",
				ProbabilityNum: 1,
				ProbabilityDen: 37,
				MultiplierNum:  3600,
				MultiplierDen:  100,
			},
			{
				RuleID:         "EVEN_MONEY",
				Description:    "RED, BLACK, EVEN ou ODD (0 perde)",
				ProbabilityNum: 18,
				ProbabilityDen: 37,
				MultiplierNum:  200,
				MultiplierDen:  100,
			},
			{
				RuleID:         "DOZEN",
				Description:    "DOZEN_1 (1..12), DOZEN_2 (13..24) ou DOZEN_3 (25..36)",
				ProbabilityNum: 12,
				ProbabilityDen: 37,
				MultiplierNum:  300,
				MultiplierDen:  100,
			},
		},
		Modes: []ModeAnalytics{
			analytics("STRAIGHT", 1.0/37.0, 36.0),
			analytics("RED", 18.0/37.0, 2.0),
			analytics("BLACK", 18.0/37.0, 2.0),
			analytics("EVEN", 18.0/37.0, 2.0),
			analytics("ODD", 18.0/37.0, 2.0),
			analytics("DOZEN_1", 12.0/37.0, 3.0),
			analytics("DOZEN_2", 12.0/37.0, 3.0),
			analytics("DOZEN_3", 12.0/37.0, 3.0),
		},
	}
	meta.SpecDigest = computeSpecDigest(meta)
	return &RouletteModel{meta: meta}
}

func (r *RouletteModel) Identity() (string, string, string) {
	return r.meta.ID, r.meta.Version, r.meta.SpecDigest
}

func (r *RouletteModel) Metadata() Metadata {
	return r.meta.Clone()
}

func (r *RouletteModel) ValidateParams(params map[string]any) (ValidatedParams, error) {
	if err := checkAllowedKeys(params, "mode", "number"); err != nil {
		return ValidatedParams{}, err
	}
	rawMode, ok := params["mode"]
	if !ok {
		return ValidatedParams{}, fmt.Errorf("%w: mode is required", ErrInvalidParams)
	}
	modeStr, ok := rawMode.(string)
	if !ok {
		return ValidatedParams{}, fmt.Errorf("%w: mode must be string", ErrInvalidParams)
	}
	mode := strings.ToUpper(strings.TrimSpace(modeStr))

	switch mode {
	case "STRAIGHT":
		rawNum, ok := params["number"]
		if !ok {
			return ValidatedParams{}, fmt.Errorf("%w: number (0..36) is required for STRAIGHT", ErrInvalidParams)
		}
		num, err := parseIntParam(rawNum)
		if err != nil || num < 0 || num > 36 {
			return ValidatedParams{}, fmt.Errorf("%w: number must be integer in [0,36]", ErrInvalidParams)
		}
		return ValidatedParams{Mode: mode, Target: &num}, nil
	case "RED", "BLACK", "EVEN", "ODD", "DOZEN_1", "DOZEN_2", "DOZEN_3":
		if _, hasNum := params["number"]; hasNum {
			return ValidatedParams{}, fmt.Errorf("%w: number not allowed for mode %s", ErrInvalidParams, mode)
		}
		return ValidatedParams{Mode: mode}, nil
	default:
		return ValidatedParams{}, fmt.Errorf("%w: unsupported roulette mode %q", ErrInvalidParams, mode)
	}
}

func (r *RouletteModel) Evaluate(stream rng.Stream, params ValidatedParams) (Outcome, error) {
	v, err := stream.Uint64n(37)
	if err != nil {
		return Outcome{}, err
	}
	if v >= 37 {
		return Outcome{}, ErrInvalidParams
	}
	pocket := int(v)
	color := RouletteColor(pocket)

	var won bool
	var multNum int64
	switch params.Mode {
	case "STRAIGHT":
		won = params.Target != nil && pocket == *params.Target
		if won {
			multNum = 3600
		}
	case "RED":
		won = color == "RED"
		if won {
			multNum = 200
		}
	case "BLACK":
		won = color == "BLACK"
		if won {
			multNum = 200
		}
	case "EVEN":
		won = pocket != 0 && pocket%2 == 0
		if won {
			multNum = 200
		}
	case "ODD":
		won = pocket%2 == 1
		if won {
			multNum = 200
		}
	case "DOZEN_1":
		won = pocket >= 1 && pocket <= 12
		if won {
			multNum = 300
		}
	case "DOZEN_2":
		won = pocket >= 13 && pocket <= 24
		if won {
			multNum = 300
		}
	case "DOZEN_3":
		won = pocket >= 25 && pocket <= 36
		if won {
			multNum = 300
		}
	default:
		return Outcome{}, fmt.Errorf("%w: unsupported mode %q", ErrInvalidParams, params.Mode)
	}

	label := "LOSS"
	if won {
		label = "WIN_" + params.Mode
	}
	return Outcome{
		ModelID:       r.meta.ID,
		ModelVersion:  r.meta.Version,
		SpecDigest:    r.meta.SpecDigest,
		Mode:          params.Mode,
		Label:         label,
		Value:         fmt.Sprintf("%d:%s", pocket, color),
		Won:           won,
		MultiplierNum: multNum,
		MultiplierDen: 100,
		Draws:         stream.Draws(),
	}, nil
}
