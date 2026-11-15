package model

import (
	"fmt"
	"math"
	"strings"

	"core-zero/internal/rng"
)

// Tira fixa e auditável de 32 paradas para cada um dos 3 rolos independentes:
// Contagem exata: SEVEN=1, DIAMOND=2, BELL=3, BAR=5, LEMON=8, CHERRY=13 (soma=32).
var defaultSlotStrip = []string{
	"CHERRY", "LEMON", "CHERRY", "BAR", "CHERRY", "BELL", "LEMON", "CHERRY",
	"DIAMOND", "CHERRY", "LEMON", "BAR", "CHERRY", "LEMON", "CHERRY", "SEVEN",
	"CHERRY", "BAR", "LEMON", "CHERRY", "BELL", "LEMON", "CHERRY", "BAR",
	"DIAMOND", "CHERRY", "LEMON", "CHERRY", "BELL", "BAR", "LEMON", "CHERRY",
}

// SlotsModel implementa máquina de símbolos 3x1 com 3 rolos de 32 paradas (32^3 = 32.768 combinações).
type SlotsModel struct {
	meta  Metadata
	strip []string
}

// NewSlotsModel instancia o modelo slots_3x1 v1.0.0 com métricas analíticas exatas.
func NewSlotsModel() *SlotsModel {
	strip := make([]string, len(defaultSlotStrip))
	copy(strip, defaultSlotStrip)

	paytable := []PaytableEntry{
		{RuleID: "TRIPLE_SEVEN", Description: "3x SEVEN", ProbabilityNum: 1, ProbabilityDen: 32768, MultiplierNum: 80000, MultiplierDen: 100},
		{RuleID: "TRIPLE_DIAMOND", Description: "3x DIAMOND", ProbabilityNum: 8, ProbabilityDen: 32768, MultiplierNum: 10000, MultiplierDen: 100},
		{RuleID: "TRIPLE_BELL", Description: "3x BELL", ProbabilityNum: 27, ProbabilityDen: 32768, MultiplierNum: 5000, MultiplierDen: 100},
		{RuleID: "TRIPLE_BAR", Description: "3x BAR", ProbabilityNum: 125, ProbabilityDen: 32768, MultiplierNum: 2000, MultiplierDen: 100},
		{RuleID: "TRIPLE_LEMON", Description: "3x LEMON", ProbabilityNum: 512, ProbabilityDen: 32768, MultiplierNum: 1000, MultiplierDen: 100},
		{RuleID: "TRIPLE_CHERRY", Description: "3x CHERRY", ProbabilityNum: 2197, ProbabilityDen: 32768, MultiplierNum: 400, MultiplierDen: 100},
		{RuleID: "DOUBLE_CHERRY", Description: "Exatamente 2x CHERRY em quaisquer 2 rolos", ProbabilityNum: 9633, ProbabilityDen: 32768, MultiplierNum: 125, MultiplierDen: 100},
		{RuleID: "NO_WIN", Description: "Sem combinação premiada", ProbabilityNum: 20265, ProbabilityDen: 32768, MultiplierNum: 0, MultiplierDen: 100},
	}

	var er, er2, hitFreq float64
	for _, entry := range paytable {
		p := float64(entry.ProbabilityNum) / float64(entry.ProbabilityDen)
		m := float64(entry.MultiplierNum) / float64(entry.MultiplierDen)
		er += p * m
		er2 += p * m * m
		if entry.MultiplierNum > 0 {
			hitFreq += p
		}
	}
	variance := er2 - er*er

	meta := Metadata{
		ID:                  "slots_3x1",
		Version:             "v1.0.0",
		Name:                "Máquina de Símbolos 3x1 Experimental",
		Description:         "3 rolos virtuais independentes com 32 paradas por rolo e paytable fixa sem near-miss artificial (RTS 7C).",
		OutcomeSpaceSize:    32768,
		DistributionSummary: "3 sorteios independentes uniformes em {0..31}; 32^3 = 32.768 combinações equiprováveis",
		DefaultMode:         "STANDARD",
		Paytable:            paytable,
		Modes: []ModeAnalytics{
			{
				Mode:           "STANDARD",
				TheoreticalRTP: er,
				HouseEdge:      1.0 - er,
				Variance:       variance,
				StdDev:         math.Sqrt(variance),
				HitFrequency:   hitFreq,
			},
		},
		ReelStrips: [][]string{strip, strip, strip},
	}
	meta.SpecDigest = computeSpecDigest(meta)
	return &SlotsModel{
		meta:  meta,
		strip: strip,
	}
}

func (s *SlotsModel) Identity() (string, string, string) {
	return s.meta.ID, s.meta.Version, s.meta.SpecDigest
}

func (s *SlotsModel) Metadata() Metadata {
	return s.meta.Clone()
}

func (s *SlotsModel) ValidateParams(params map[string]any) (ValidatedParams, error) {
	if err := checkAllowedKeys(params, "mode"); err != nil {
		return ValidatedParams{}, err
	}
	if rawMode, ok := params["mode"]; ok {
		modeStr, ok := rawMode.(string)
		if !ok || strings.ToUpper(strings.TrimSpace(modeStr)) != "STANDARD" {
			return ValidatedParams{}, fmt.Errorf("%w: slots mode must be STANDARD", ErrInvalidParams)
		}
	}
	return ValidatedParams{Mode: "STANDARD"}, nil
}

func (s *SlotsModel) Evaluate(stream rng.Stream, params ValidatedParams) (Outcome, error) {
	symbols := make([]string, 3)
	for i := 0; i < 3; i++ {
		idx, err := stream.Uint64n(uint64(len(s.strip)))
		if err != nil {
			return Outcome{}, err
		}
		symbols[i] = s.strip[idx]
	}

	label, multNum := evaluateSlotSymbols(symbols[0], symbols[1], symbols[2])
	return Outcome{
		ModelID:       s.meta.ID,
		ModelVersion:  s.meta.Version,
		SpecDigest:    s.meta.SpecDigest,
		Mode:          "STANDARD",
		Label:         label,
		Value:         symbols[0] + "|" + symbols[1] + "|" + symbols[2],
		Symbols:       symbols,
		Won:           multNum > 0,
		MultiplierNum: multNum,
		MultiplierDen: 100,
		Draws:         stream.Draws(),
	}, nil
}

func evaluateSlotSymbols(a, b, c string) (string, int64) {
	if a == b && b == c {
		switch a {
		case "SEVEN":
			return "TRIPLE_SEVEN", 80000
		case "DIAMOND":
			return "TRIPLE_DIAMOND", 10000
		case "BELL":
			return "TRIPLE_BELL", 5000
		case "BAR":
			return "TRIPLE_BAR", 2000
		case "LEMON":
			return "TRIPLE_LEMON", 1000
		case "CHERRY":
			return "TRIPLE_CHERRY", 400
		}
	}
	cherries := 0
	if a == "CHERRY" {
		cherries++
	}
	if b == "CHERRY" {
		cherries++
	}
	if c == "CHERRY" {
		cherries++
	}
	if cherries == 2 {
		return "DOUBLE_CHERRY", 125
	}
	return "NO_WIN", 0
}
