package model

import (
	"fmt"
	"math"
	"strings"

	"core-zero/internal/rng"
)

const limboOutcomeSpace = 10000

// LimboModel implementa multiplicador alvo contínuo discretizado em 10.000 estados (RTP 96%).
type LimboModel struct {
	meta Metadata
}

type limboModeSpec struct {
	mode       string
	probNum    int64
	targetX100 int64
	desc       string
}

func limboModeSpecs() []limboModeSpec {
	return []limboModeSpec{
		{mode: "TARGET_2X", probNum: 4800, targetX100: 200, desc: "Alvo 2.00x (p = 48.00%)"},
		{mode: "TARGET_4X", probNum: 2400, targetX100: 400, desc: "Alvo 4.00x (p = 24.00%)"},
		{mode: "TARGET_10X", probNum: 960, targetX100: 1000, desc: "Alvo 10.00x (p = 9.60%)"},
		{mode: "TARGET_25X", probNum: 384, targetX100: 2500, desc: "Alvo 25.00x (p = 3.84%)"},
		{mode: "TARGET_100X", probNum: 96, targetX100: 10000, desc: "Alvo 100.00x (p = 0.96%)"},
	}
}

func lookupLimboTargetX100(mode string) (int64, bool) {
	for _, spec := range limboModeSpecs() {
		if spec.mode == mode {
			return spec.targetX100, true
		}
	}
	return 0, false
}

// ComputeLimboResultX100 converte um sorteio uniforme em [0, 9999] para multiplicador em centésimos (100..960000).
func ComputeLimboResultX100(roll int) int64 {
	if roll < 0 || roll >= 9600 {
		return 100
	}
	return 960000 / int64(roll+1)
}

// NewLimboModel instancia o modelo limbo v1.0.0.
func NewLimboModel() *LimboModel {
	specs := limboModeSpecs()
	paytable := make([]PaytableEntry, 0, len(specs))
	modes := make([]ModeAnalytics, 0, len(specs))

	for _, s := range specs {
		p := float64(s.probNum) / float64(limboOutcomeSpace)
		m := float64(s.targetX100) / 100.0
		rtp := p * m
		variance := p*m*m - rtp*rtp
		paytable = append(paytable, PaytableEntry{
			RuleID:         s.mode,
			Description:    s.desc,
			ProbabilityNum: s.probNum,
			ProbabilityDen: limboOutcomeSpace,
			MultiplierNum:  s.targetX100,
			MultiplierDen:  100,
		})
		modes = append(modes, ModeAnalytics{
			Mode:           s.mode,
			TheoreticalRTP: rtp,
			HouseEdge:      1.0 - rtp,
			Variance:       variance,
			StdDev:         math.Sqrt(variance),
			HitFrequency:   p,
		})
	}

	meta := Metadata{
		ID:                  "limbo",
		Version:             "v1.0.0",
		Name:                "Limbo Multiplicador Alvo",
		Description:         "Sorteio uniforme discreto em 10.000 estados com 5 faixas de multiplicador alvo e RTP fixo de 96%.",
		OutcomeSpaceSize:    limboOutcomeSpace,
		DistributionSummary: "Uniforme discreta em {0..9999} mapeada via floor(960000/(roll+1)) para [1.00x, 9600.00x]",
		DefaultMode:         "TARGET_2X",
		Paytable:            paytable,
		Modes:               modes,
	}
	meta.SpecDigest = computeSpecDigest(meta)
	return &LimboModel{meta: meta}
}

func (l *LimboModel) Identity() (string, string, string) {
	return l.meta.ID, l.meta.Version, l.meta.SpecDigest
}

func (l *LimboModel) Metadata() Metadata {
	return l.meta.Clone()
}

func (l *LimboModel) ValidateParams(params map[string]any) (ValidatedParams, error) {
	if err := checkAllowedKeys(params, "mode"); err != nil {
		return ValidatedParams{}, err
	}
	mode := l.meta.DefaultMode
	if rawMode, ok := params["mode"]; ok {
		modeStr, ok := rawMode.(string)
		if !ok {
			return ValidatedParams{}, fmt.Errorf("%w: mode must be string", ErrInvalidParams)
		}
		mode = strings.ToUpper(strings.TrimSpace(modeStr))
	}
	if _, ok := lookupLimboTargetX100(mode); !ok {
		return ValidatedParams{}, fmt.Errorf("%w: unsupported limbo mode %q", ErrInvalidParams, mode)
	}
	return ValidatedParams{Mode: mode}, nil
}

func (l *LimboModel) Evaluate(stream rng.Stream, params ValidatedParams) (Outcome, error) {
	targetX100, ok := lookupLimboTargetX100(params.Mode)
	if !ok {
		return Outcome{}, fmt.Errorf("%w: unsupported mode %q", ErrInvalidParams, params.Mode)
	}
	v, err := stream.Uint64n(limboOutcomeSpace)
	if err != nil {
		return Outcome{}, err
	}
	if v >= limboOutcomeSpace {
		return Outcome{}, ErrInvalidParams
	}

	roll := int(v)
	resultX100 := ComputeLimboResultX100(roll)
	won := resultX100 >= targetX100
	label := "LOSS"
	var multNum int64
	if won {
		label = "WIN_" + params.Mode
		multNum = targetX100
	}

	return Outcome{
		ModelID:       l.meta.ID,
		ModelVersion:  l.meta.Version,
		SpecDigest:    l.meta.SpecDigest,
		Mode:          params.Mode,
		Label:         label,
		Value:         fmt.Sprintf("%d:%d", roll, resultX100),
		Won:           won,
		MultiplierNum: multNum,
		MultiplierDen: 100,
		Draws:         stream.Draws(),
	}, nil
}
