package model

import (
	"fmt"
	"math"
	"strings"

	"core-zero/internal/rng"
)

// CoinFlipModel implementa cara ou coroa uniforme (0=CARA, 1=COROA) com payout 1.96x (RTP 98%).
type CoinFlipModel struct {
	meta Metadata
}

// NewCoinFlipModel instancia o modelo coinflip v1.0.0.
func NewCoinFlipModel() *CoinFlipModel {
	p := 0.5
	m := 1.96
	rtp := p * m
	variance := p*m*m - rtp*rtp
	meta := Metadata{
		ID:                  "coinflip",
		Version:             "v1.0.0",
		Name:                "Cara ou Coroa Experimental",
		Description:         "Sorteio uniforme binário entre CARA e COROA com multiplicador 1.96x.",
		OutcomeSpaceSize:    2,
		DistributionSummary: "Uniforme discreta em {0, 1} (Bernoulli p = 0.5)",
		DefaultMode:         "STANDARD",
		Paytable: []PaytableEntry{
			{
				RuleID:         "WIN_MATCH",
				Description:    "Acerto da face escolhida (CARA ou COROA)",
				ProbabilityNum: 1,
				ProbabilityDen: 2,
				MultiplierNum:  196,
				MultiplierDen:  100,
			},
			{
				RuleID:         "LOSS",
				Description:    "Face oposta sorteada",
				ProbabilityNum: 1,
				ProbabilityDen: 2,
				MultiplierNum:  0,
				MultiplierDen:  100,
			},
		},
		Modes: []ModeAnalytics{
			{
				Mode:           "STANDARD",
				TheoreticalRTP: rtp,
				HouseEdge:      1.0 - rtp,
				Variance:       variance,
				StdDev:         math.Sqrt(variance),
				HitFrequency:   p,
			},
		},
	}
	meta.SpecDigest = computeSpecDigest(meta)
	return &CoinFlipModel{meta: meta}
}

func (c *CoinFlipModel) Identity() (string, string, string) {
	return c.meta.ID, c.meta.Version, c.meta.SpecDigest
}

func (c *CoinFlipModel) Metadata() Metadata {
	return c.meta.Clone()
}

func (c *CoinFlipModel) ValidateParams(params map[string]any) (ValidatedParams, error) {
	if err := checkAllowedKeys(params, "choice", "mode"); err != nil {
		return ValidatedParams{}, err
	}
	if rawMode, ok := params["mode"]; ok {
		modeStr, ok := rawMode.(string)
		if !ok || strings.ToUpper(strings.TrimSpace(modeStr)) != "STANDARD" {
			return ValidatedParams{}, fmt.Errorf("%w: coinflip mode must be STANDARD", ErrInvalidParams)
		}
	}
	rawChoice, ok := params["choice"]
	if !ok {
		return ValidatedParams{}, fmt.Errorf("%w: choice is required (CARA or COROA)", ErrInvalidParams)
	}
	choiceStr, ok := rawChoice.(string)
	if !ok {
		return ValidatedParams{}, fmt.Errorf("%w: choice must be a string", ErrInvalidParams)
	}
	choice := strings.ToUpper(strings.TrimSpace(choiceStr))
	if choice != "CARA" && choice != "COROA" {
		return ValidatedParams{}, fmt.Errorf("%w: choice must be CARA or COROA", ErrInvalidParams)
	}
	return ValidatedParams{
		Mode:   "STANDARD",
		Choice: choice,
	}, nil
}

func (c *CoinFlipModel) Evaluate(stream rng.Stream, params ValidatedParams) (Outcome, error) {
	v, err := stream.Uint64n(2)
	if err != nil {
		return Outcome{}, err
	}
	landed := "CARA"
	if v == 1 {
		landed = "COROA"
	}
	won := landed == params.Choice
	multNum := int64(0)
	label := "LOSS"
	if won {
		multNum = 196
		label = "WIN_MATCH"
	}
	return Outcome{
		ModelID:       c.meta.ID,
		ModelVersion:  c.meta.Version,
		SpecDigest:    c.meta.SpecDigest,
		Mode:          "STANDARD",
		Label:         label,
		Value:         landed,
		Won:           won,
		MultiplierNum: multNum,
		MultiplierDen: 100,
		Draws:         stream.Draws(),
	}, nil
}
