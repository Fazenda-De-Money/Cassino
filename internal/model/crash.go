package model

import (
	"errors"
	"fmt"
	"math"
	"strconv"
	"strings"

	"core-zero/internal/rng"
)

// Modelo crash (jogo "Aviador Esmeralda"): o ponto de queda É o resultado do Limbo para o mesmo sorteio
// (ComputeLimboResultX100: floor(960000/(roll+1)) sobre 10.000 estados, RTP 96%, teto 9600x). É a mesma fórmula
// da demo visual de crash do player, que só corta a exibição em 100x. Para qualquer alvo T (centésimos) entre 1.01x e 9600x,
// P(queda >= T) = floor(960000/T)/10.000, logo QUALQUER estratégia de cash-out retorna no máximo 96%.
// O modelo é puro: recebe o cash-out decidido pelo jogador (manual ou automático) e devolve vitória/derrota.
const (
	CrashModelID      = "crash"
	CrashModelVersion = "v1.0.0"

	crashOutcomeSpace = limboOutcomeSpace
	crashScaleX100    = 960_000 // 0,96 × 10.000 estados × 100 (centésimos), mesma constante do Limbo

	// CrashMinCashoutX100 é o menor cash-out aceito (1.01x); 1.00x representa queda imediata.
	CrashMinCashoutX100 int64 = 101
	// CrashMaxX100 é o maior ponto de queda possível (roll 0 => 9600,00x).
	CrashMaxX100 int64 = crashScaleX100

	crashModeCashout   = "CASHOUT"
	crashModeNoCashout = "NO_CASHOUT"
)

// ErrInvalidCrashValue indica valor de outcome crash fora do formato "<roll>:<queda_x100>:<cashout_x100>".
var ErrInvalidCrashValue = errors.New("model: invalid crash outcome value")

// CrashModel implementa o ponto de queda provably fair do crash com cash-out diferido.
type CrashModel struct {
	meta Metadata
}

type crashReferenceTarget struct {
	rule       string
	targetX100 int64
}

func crashReferenceTargets() []crashReferenceTarget {
	return []crashReferenceTarget{
		{rule: "CASHOUT_1_01X", targetX100: 101},
		{rule: "CASHOUT_1_50X", targetX100: 150},
		{rule: "CASHOUT_2X", targetX100: 200},
		{rule: "CASHOUT_5X", targetX100: 500},
		{rule: "CASHOUT_10X", targetX100: 1000},
		{rule: "CASHOUT_100X", targetX100: 10000},
		{rule: "CASHOUT_1000X", targetX100: 100000},
		{rule: "CASHOUT_9600X", targetX100: CrashMaxX100},
	}
}

// ComputeCrashPointX100 converte o sorteio uniforme em [0, 9999] no ponto de queda em centésimos (100..960000).
func ComputeCrashPointX100(roll uint64) int64 {
	if roll >= crashOutcomeSpace {
		return 100
	}
	return ComputeLimboResultX100(int(roll))
}

// CrashSurvivalCount devolve quantos dos 10.000 estados mantêm o avião no ar até targetX100 (inclusive).
func CrashSurvivalCount(targetX100 int64) int64 {
	if targetX100 <= 100 {
		return crashOutcomeSpace
	}
	if targetX100 > CrashMaxX100 {
		return 0
	}
	return crashScaleX100 / targetX100
}

// ParseCrashValue decompõe o Value "<roll>:<queda_x100>:<cashout_x100>" de um outcome crash.
func ParseCrashValue(value string) (roll uint64, crashX100, cashoutX100 int64, err error) {
	parts := strings.Split(value, ":")
	if len(parts) != 3 {
		return 0, 0, 0, ErrInvalidCrashValue
	}
	roll, err = strconv.ParseUint(parts[0], 10, 64)
	if err != nil || roll >= crashOutcomeSpace {
		return 0, 0, 0, ErrInvalidCrashValue
	}
	crashX100, err = strconv.ParseInt(parts[1], 10, 64)
	if err != nil || crashX100 != ComputeCrashPointX100(roll) {
		return 0, 0, 0, ErrInvalidCrashValue
	}
	cashoutX100, err = strconv.ParseInt(parts[2], 10, 64)
	if err != nil || cashoutX100 < 0 || cashoutX100 > CrashMaxX100 {
		return 0, 0, 0, ErrInvalidCrashValue
	}
	return roll, crashX100, cashoutX100, nil
}

// NewCrashModel instancia o modelo crash v1.0.0.
func NewCrashModel() *CrashModel {
	targets := crashReferenceTargets()
	paytable := make([]PaytableEntry, 0, len(targets))
	modes := make([]ModeAnalytics, 0, len(targets))
	for _, t := range targets {
		hits := CrashSurvivalCount(t.targetX100)
		p := float64(hits) / float64(crashOutcomeSpace)
		m := float64(t.targetX100) / 100.0
		rtp := p * m
		variance := p*m*m - rtp*rtp
		paytable = append(paytable, PaytableEntry{
			RuleID:         t.rule,
			Description:    fmt.Sprintf("Cash-out em %d.%02dx sobrevive em %d de %d estados", t.targetX100/100, t.targetX100%100, hits, crashOutcomeSpace),
			ProbabilityNum: hits,
			ProbabilityDen: crashOutcomeSpace,
			MultiplierNum:  t.targetX100,
			MultiplierDen:  100,
		})
		modes = append(modes, ModeAnalytics{
			Mode:           t.rule,
			TheoreticalRTP: rtp,
			HouseEdge:      1.0 - rtp,
			Variance:       variance,
			StdDev:         math.Sqrt(variance),
			HitFrequency:   p,
		})
	}

	meta := Metadata{
		ID:                  CrashModelID,
		Version:             CrashModelVersion,
		Name:                "Crash Aviador (cash-out diferido)",
		Description:         "Ponto de queda sorteado na decolagem com a mesma matemática do Limbo (10.000 estados, RTP 96%, teto 9600x); o jogador decide o cash-out durante o voo.",
		OutcomeSpaceSize:    crashOutcomeSpace,
		DistributionSummary: "Uniforme discreta em {0..9999} mapeada via floor(960000/(roll+1)) para [1.01x, 9600.00x]; abaixo de 1.01x vira queda imediata em 1.00x",
		DefaultMode:         "CASHOUT_2X",
		Paytable:            paytable,
		Modes:               modes,
	}
	meta.SpecDigest = computeSpecDigest(meta)
	return &CrashModel{meta: meta}
}

func (c *CrashModel) Identity() (string, string, string) {
	return c.meta.ID, c.meta.Version, c.meta.SpecDigest
}

func (c *CrashModel) Metadata() Metadata {
	return c.meta.Clone()
}

// ValidateParams aceita somente "cashout_x100" (opcional): o multiplicador em que o jogador saiu do voo.
// Sem cash-out, a rodada é avaliada como NO_CASHOUT (o avião caiu com a aposta).
func (c *CrashModel) ValidateParams(params map[string]any) (ValidatedParams, error) {
	if err := checkAllowedKeys(params, "cashout_x100"); err != nil {
		return ValidatedParams{}, err
	}
	raw, ok := params["cashout_x100"]
	if !ok {
		return ValidatedParams{Mode: crashModeNoCashout}, nil
	}
	v, err := parseIntParam(raw)
	if err != nil {
		return ValidatedParams{}, fmt.Errorf("%w: cashout_x100 must be integer", ErrInvalidParams)
	}
	if int64(v) < CrashMinCashoutX100 || int64(v) > CrashMaxX100 {
		return ValidatedParams{}, fmt.Errorf("%w: cashout_x100 out of [%d,%d]", ErrInvalidParams, CrashMinCashoutX100, CrashMaxX100)
	}
	return ValidatedParams{Mode: crashModeCashout, Target: &v}, nil
}

func (c *CrashModel) Evaluate(stream rng.Stream, params ValidatedParams) (Outcome, error) {
	var cashoutX100 int64
	switch params.Mode {
	case crashModeCashout:
		if params.Target == nil {
			return Outcome{}, fmt.Errorf("%w: cashout_x100 required for CASHOUT", ErrInvalidParams)
		}
		cashoutX100 = int64(*params.Target)
	case crashModeNoCashout:
	default:
		return Outcome{}, fmt.Errorf("%w: unsupported crash mode %q", ErrInvalidParams, params.Mode)
	}
	v, err := stream.Uint64n(crashOutcomeSpace)
	if err != nil {
		return Outcome{}, err
	}
	if v >= crashOutcomeSpace {
		return Outcome{}, ErrInvalidParams
	}

	crashX100 := ComputeCrashPointX100(v)
	won := cashoutX100 >= CrashMinCashoutX100 && cashoutX100 <= crashX100
	label := "CRASH"
	var multNum int64
	if won {
		label = "CASHOUT"
		multNum = cashoutX100
	}
	return Outcome{
		ModelID:       c.meta.ID,
		ModelVersion:  c.meta.Version,
		SpecDigest:    c.meta.SpecDigest,
		Mode:          params.Mode,
		Label:         label,
		Value:         fmt.Sprintf("%d:%d:%d", v, crashX100, cashoutX100),
		Won:           won,
		MultiplierNum: multNum,
		MultiplierDen: 100,
		Draws:         stream.Draws(),
	}, nil
}
