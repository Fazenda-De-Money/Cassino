package model

import (
	"fmt"
	"math"
	"strconv"
	"strings"

	"core-zero/internal/rng"
)

// DiceModel implementa dado justo de 6 faces (1..6) com modos EXACT, HIGH, LOW e OVER_4 (RTP 96%).
type DiceModel struct {
	meta Metadata
}

// NewDiceModel instancia o modelo dice v1.0.0.
func NewDiceModel() *DiceModel {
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
		ID:                  "dice",
		Version:             "v1.0.0",
		Name:                "Dado Experimental D6",
		Description:         "Lançamento uniforme discreto de dado de 6 faces (1..6) com 4 modos de aposta e RTP fixo de 96%.",
		OutcomeSpaceSize:    6,
		DistributionSummary: "Uniforme discreta em {1, 2, 3, 4, 5, 6} (p = 1/6 por face)",
		DefaultMode:         "EXACT",
		Paytable: []PaytableEntry{
			{
				RuleID:         "EXACT",
				Description:    "Acerto exato da face escolhida (1..6)",
				ProbabilityNum: 1,
				ProbabilityDen: 6,
				MultiplierNum:  576,
				MultiplierDen:  100,
			},
			{
				RuleID:         "HIGH",
				Description:    "Face >= 4 (4, 5 ou 6)",
				ProbabilityNum: 1,
				ProbabilityDen: 2,
				MultiplierNum:  192,
				MultiplierDen:  100,
			},
			{
				RuleID:         "LOW",
				Description:    "Face <= 3 (1, 2 ou 3)",
				ProbabilityNum: 1,
				ProbabilityDen: 2,
				MultiplierNum:  192,
				MultiplierDen:  100,
			},
			{
				RuleID:         "OVER_4",
				Description:    "Face >= 5 (5 ou 6)",
				ProbabilityNum: 1,
				ProbabilityDen: 3,
				MultiplierNum:  288,
				MultiplierDen:  100,
			},
		},
		Modes: []ModeAnalytics{
			analytics("EXACT", 1.0/6.0, 5.76),
			analytics("HIGH", 0.5, 1.92),
			analytics("LOW", 0.5, 1.92),
			analytics("OVER_4", 1.0/3.0, 2.88),
		},
	}
	meta.SpecDigest = computeSpecDigest(meta)
	return &DiceModel{meta: meta}
}

func (d *DiceModel) Identity() (string, string, string) {
	return d.meta.ID, d.meta.Version, d.meta.SpecDigest
}

func (d *DiceModel) Metadata() Metadata {
	return d.meta.Clone()
}

func (d *DiceModel) ValidateParams(params map[string]any) (ValidatedParams, error) {
	if err := checkAllowedKeys(params, "mode", "target"); err != nil {
		return ValidatedParams{}, err
	}
	rawMode, ok := params["mode"]
	if !ok {
		return ValidatedParams{}, fmt.Errorf("%w: mode is required (EXACT, HIGH, LOW, OVER_4)", ErrInvalidParams)
	}
	modeStr, ok := rawMode.(string)
	if !ok {
		return ValidatedParams{}, fmt.Errorf("%w: mode must be string", ErrInvalidParams)
	}
	mode := strings.ToUpper(strings.TrimSpace(modeStr))

	switch mode {
	case "EXACT":
		rawTarget, ok := params["target"]
		if !ok {
			return ValidatedParams{}, fmt.Errorf("%w: target (1..6) is required for EXACT mode", ErrInvalidParams)
		}
		target, err := parseIntParam(rawTarget)
		if err != nil || target < 1 || target > 6 {
			return ValidatedParams{}, fmt.Errorf("%w: target must be integer in [1,6]", ErrInvalidParams)
		}
		return ValidatedParams{Mode: mode, Target: &target}, nil
	case "HIGH", "LOW", "OVER_4":
		if _, hasTarget := params["target"]; hasTarget {
			return ValidatedParams{}, fmt.Errorf("%w: target not allowed for mode %s", ErrInvalidParams, mode)
		}
		return ValidatedParams{Mode: mode}, nil
	default:
		return ValidatedParams{}, fmt.Errorf("%w: unsupported dice mode %q", ErrInvalidParams, mode)
	}
}

func (d *DiceModel) Evaluate(stream rng.Stream, params ValidatedParams) (Outcome, error) {
	v, err := stream.Uint64n(6)
	if err != nil {
		return Outcome{}, err
	}
	if v >= 6 {
		return Outcome{}, ErrInvalidParams
	}
	face := int(v) + 1

	var won bool
	var multNum int64
	switch params.Mode {
	case "EXACT":
		won = params.Target != nil && face == *params.Target
		if won {
			multNum = 576
		}
	case "HIGH":
		won = face >= 4
		if won {
			multNum = 192
		}
	case "LOW":
		won = face <= 3
		if won {
			multNum = 192
		}
	case "OVER_4":
		won = face >= 5
		if won {
			multNum = 288
		}
	default:
		return Outcome{}, fmt.Errorf("%w: unsupported mode %q", ErrInvalidParams, params.Mode)
	}

	label := "LOSS"
	if won {
		label = "WIN_" + params.Mode
	}
	return Outcome{
		ModelID:       d.meta.ID,
		ModelVersion:  d.meta.Version,
		SpecDigest:    d.meta.SpecDigest,
		Mode:          params.Mode,
		Label:         label,
		Value:         strconv.Itoa(face),
		Won:           won,
		MultiplierNum: multNum,
		MultiplierDen: 100,
		Draws:         stream.Draws(),
	}, nil
}
