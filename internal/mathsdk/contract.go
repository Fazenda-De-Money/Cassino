// Package mathsdk fornece contratos reutilizáveis, isolamento Blind Math e gates de pureza
// para os modelos matemáticos experimentais do CORE_ZERO (sem dinheiro real).
package mathsdk

import (
	"encoding/json"
	"errors"
	"fmt"
	"math/big"
	"sort"

	"core-zero/internal/model"
)

var (
	// ErrSpecValidation indica inconsistência estrutural na especificação declarada do modelo.
	ErrSpecValidation = errors.New("mathsdk: invalid model specification")
)

// OutcomeDescriptor descreve uma regra/faixa possível da paytable com probabilidade exata.
type OutcomeDescriptor struct {
	RuleID         string  `json:"rule_id"`
	Description    string  `json:"description"`
	ProbabilityNum int64   `json:"probability_num"`
	ProbabilityDen int64   `json:"probability_den"`
	Probability    float64 `json:"probability"`
	MultiplierNum  int64   `json:"multiplier_num"`
	MultiplierDen  int64   `json:"multiplier_den"`
	Multiplier     float64 `json:"multiplier"`
}

// ModeMetrics apresenta EV, RTP, house edge, variância e desvio padrão por modo de aposta.
type ModeMetrics struct {
	Mode                 string  `json:"mode"`
	TheoreticalRTP       float64 `json:"theoretical_rtp"`
	ExpectedValuePerUnit float64 `json:"expected_value_per_unit"`
	NetEVPerUnit         float64 `json:"net_ev_per_unit"`
	HouseEdge            float64 `json:"house_edge"`
	Variance             float64 `json:"variance"`
	StdDev               float64 `json:"std_dev"`
	HitFrequency         float64 `json:"hit_frequency"`
}

// ParamFieldSchema define um campo permitido de aposta para validação e consumo pelo frontend.
type ParamFieldSchema struct {
	Name        string   `json:"name"`
	Type        string   `json:"type"`
	Required    bool     `json:"required"`
	RequiredFor []string `json:"required_for,omitempty"`
	Enum        []string `json:"enum,omitempty"`
	MinInt      *int     `json:"min_int,omitempty"`
	MaxInt      *int     `json:"max_int,omitempty"`
	Description string   `json:"description"`
}

// ParamSchema descreve as entradas matemáticas autorizadas para o modelo (allowlist).
type ParamSchema struct {
	AllowUnknownKeys bool               `json:"allow_unknown_keys"`
	Fields           []ParamFieldSchema `json:"fields"`
}

// RenderHints expõe metadados declarativos de apresentação sem incluir lógica de UI/renderer.
type RenderHints struct {
	RendererKind     string         `json:"renderer_kind"`
	ExperimentalOnly bool           `json:"experimental_only"`
	Currency         string         `json:"currency"`
	AnimationHints   map[string]any `json:"animation_hints"`
}

// DeclaredDistribution resume o espaço amostral e a integridade racional da distribuição.
type DeclaredDistribution struct {
	Summary            string `json:"summary"`
	OutcomeSpaceSize   int    `json:"outcome_space_size"`
	AtomProbabilityRat string `json:"atom_probability_rational"`
	PartitionsSpace    bool   `json:"partitions_space"`
	PaytableSumRat     string `json:"paytable_sum_rational"`
}

// ModelSpec consolida o contrato completo de um modelo matemático no SDK.
type ModelSpec struct {
	ModelID              string               `json:"model_id"`
	Version              string               `json:"version"`
	Name                 string               `json:"name"`
	Description          string               `json:"description"`
	SpecDigest           string               `json:"spec_digest"`
	DefaultMode          string               `json:"default_mode"`
	DeclaredDistribution DeclaredDistribution `json:"declared_distribution"`
	PossibleOutcomes     []OutcomeDescriptor  `json:"possible_outcomes"`
	Modes                []ModeMetrics        `json:"modes"`
	ReelStrips           [][]string           `json:"reel_strips,omitempty"`
	ParamSchema          ParamSchema          `json:"param_schema"`
	RenderHints          RenderHints          `json:"render_hints"`
	ExperimentalOnly     bool                 `json:"experimental_only"`
}

// ReferenceVector documenta um vetor reproduzível de referência (apenas para testes/verificação).
type ReferenceVector struct {
	ModelID      string         `json:"model_id"`
	ModelVersion string         `json:"model_version"`
	SpecDigest   string         `json:"spec_digest"`
	Mode         string         `json:"mode"`
	Stake        int64          `json:"stake"`
	BetParams    map[string]any `json:"bet_params"`
	ExpectedEV   float64        `json:"expected_ev"`
}

// BuildModelSpec constrói o contrato estruturado e verificado de um modelo sem alterar suas probabilidades.
func BuildModelSpec(m model.MathModel) (ModelSpec, error) {
	if m == nil {
		return ModelSpec{}, fmt.Errorf("%w: nil model", ErrSpecValidation)
	}
	id, ver, digest := m.Identity()
	meta := m.Metadata()
	if meta.ID == "" || meta.Version == "" || meta.SpecDigest == "" {
		return ModelSpec{}, fmt.Errorf("%w: incomplete identity/digest", ErrSpecValidation)
	}
	if id != meta.ID || ver != meta.Version || digest != meta.SpecDigest {
		return ModelSpec{}, fmt.Errorf("%w: identity/metadata mismatch for %s", ErrSpecValidation, meta.ID)
	}
	if meta.OutcomeSpaceSize <= 0 || len(meta.Paytable) == 0 || len(meta.Modes) == 0 {
		return ModelSpec{}, fmt.Errorf("%w: empty outcome space, paytable or modes for %s", ErrSpecValidation, meta.ID)
	}

	paySum := new(big.Rat)
	outcomes := make([]OutcomeDescriptor, 0, len(meta.Paytable))
	for _, entry := range meta.Paytable {
		if entry.ProbabilityDen <= 0 || entry.ProbabilityNum <= 0 || entry.MultiplierDen <= 0 || entry.MultiplierNum < 0 {
			return ModelSpec{}, fmt.Errorf("%w: invalid rational entry %q in %s", ErrSpecValidation, entry.RuleID, meta.ID)
		}
		pRat := big.NewRat(entry.ProbabilityNum, entry.ProbabilityDen)
		paySum.Add(paySum, pRat)
		outcomes = append(outcomes, OutcomeDescriptor{
			RuleID:         entry.RuleID,
			Description:    entry.Description,
			ProbabilityNum: entry.ProbabilityNum,
			ProbabilityDen: entry.ProbabilityDen,
			Probability:    float64(entry.ProbabilityNum) / float64(entry.ProbabilityDen),
			MultiplierNum:  entry.MultiplierNum,
			MultiplierDen:  entry.MultiplierDen,
			Multiplier:     float64(entry.MultiplierNum) / float64(entry.MultiplierDen),
		})
	}

	modes := make([]ModeMetrics, 0, len(meta.Modes))
	for _, ma := range meta.Modes {
		modes = append(modes, ModeMetrics{
			Mode:                 ma.Mode,
			TheoreticalRTP:       ma.TheoreticalRTP,
			ExpectedValuePerUnit: ma.TheoreticalRTP,
			NetEVPerUnit:         ma.TheoreticalRTP - 1.0,
			HouseEdge:            ma.HouseEdge,
			Variance:             ma.Variance,
			StdDev:               ma.StdDev,
			HitFrequency:         ma.HitFrequency,
		})
	}

	partitions := paySum.Cmp(big.NewRat(1, 1)) == 0
	if (meta.ID == "coinflip" || meta.ID == "slots_3x1") && !partitions {
		return ModelSpec{}, fmt.Errorf("%w: model %s paytable sum must equal 1, got %s", ErrSpecValidation, meta.ID, paySum.RatString())
	}

	atom := big.NewRat(1, int64(meta.OutcomeSpaceSize))
	spec := ModelSpec{
		ModelID:     meta.ID,
		Version:     meta.Version,
		Name:        meta.Name,
		Description: meta.Description,
		SpecDigest:  meta.SpecDigest,
		DefaultMode: meta.DefaultMode,
		DeclaredDistribution: DeclaredDistribution{
			Summary:            meta.DistributionSummary,
			OutcomeSpaceSize:   meta.OutcomeSpaceSize,
			AtomProbabilityRat: atom.RatString(),
			PartitionsSpace:    partitions,
			PaytableSumRat:     paySum.RatString(),
		},
		PossibleOutcomes: outcomes,
		Modes:            modes,
		ReelStrips:       meta.ReelStrips,
		ParamSchema:      schemaForModel(meta.ID),
		RenderHints:      renderHintsForModel(meta),
		ExperimentalOnly: true,
	}
	return spec, nil
}

// Catalog retorna os contratos ordenados de todos os modelos registrados.
func Catalog(reg *model.Registry) ([]ModelSpec, error) {
	if reg == nil {
		return nil, fmt.Errorf("%w: nil registry", ErrSpecValidation)
	}
	metas := reg.List()
	out := make([]ModelSpec, 0, len(metas))
	for _, meta := range metas {
		m, err := reg.Get(meta.ID, meta.Version)
		if err != nil {
			return nil, err
		}
		spec, err := BuildModelSpec(m)
		if err != nil {
			return nil, err
		}
		out = append(out, spec)
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].ModelID == out[j].ModelID {
			return out[i].Version < out[j].Version
		}
		return out[i].ModelID < out[j].ModelID
	})
	return out, nil
}

// FindModelSpec localiza um modelo por ID e versão (ou última registrada se version == "") e gera seu ModelSpec.
func FindModelSpec(reg *model.Registry, id, version string) (ModelSpec, error) {
	if reg == nil {
		return ModelSpec{}, fmt.Errorf("%w: nil registry", ErrSpecValidation)
	}
	m, err := reg.Get(id, version)
	if err != nil {
		return ModelSpec{}, err
	}
	return BuildModelSpec(m)
}

// ValidateConfig aplica Blind Math (sanitização) seguida pela validação oficial do modelo.
func ValidateConfig(m model.MathModel, params map[string]any) (model.ValidatedParams, error) {
	if m == nil {
		return model.ValidatedParams{}, fmt.Errorf("%w: nil model", ErrSpecValidation)
	}
	clean, err := SanitizeGameIntent(params)
	if err != nil {
		return model.ValidatedParams{}, err
	}
	return m.ValidateParams(clean)
}

// CanonicalJSON serializa o ModelSpec de forma determinística para inspeção/exportação.
func (s ModelSpec) CanonicalJSON() ([]byte, error) {
	return json.Marshal(s)
}

func intPtr(v int) *int { return &v }

func schemaForModel(modelID string) ParamSchema {
	switch modelID {
	case "coinflip":
		return ParamSchema{
			AllowUnknownKeys: false,
			Fields: []ParamFieldSchema{
				{Name: "mode", Type: "string", Required: false, Enum: []string{"STANDARD"}, Description: "Modo único padrão."},
				{Name: "choice", Type: "string", Required: true, Enum: []string{"CARA", "COROA"}, Description: "Face escolhida."},
			},
		}
	case "dice":
		return ParamSchema{
			AllowUnknownKeys: false,
			Fields: []ParamFieldSchema{
				{Name: "mode", Type: "string", Required: true, Enum: []string{"EXACT", "HIGH", "LOW", "OVER_4"}, Description: "Modo de aposta D6."},
				{Name: "target", Type: "integer", Required: false, RequiredFor: []string{"EXACT"}, MinInt: intPtr(1), MaxInt: intPtr(6), Description: "Face alvo (1..6) obrigatória no modo EXACT."},
			},
		}
	case "roulette_eu":
		return ParamSchema{
			AllowUnknownKeys: false,
			Fields: []ParamFieldSchema{
				{Name: "mode", Type: "string", Required: true, Enum: []string{"STRAIGHT", "RED", "BLACK", "EVEN", "ODD", "DOZEN_1", "DOZEN_2", "DOZEN_3"}, Description: "Tipo de aposta na roleta europeia."},
				{Name: "number", Type: "integer", Required: false, RequiredFor: []string{"STRAIGHT"}, MinInt: intPtr(0), MaxInt: intPtr(36), Description: "Número pleno (0..36) obrigatório no modo STRAIGHT."},
			},
		}
	case "slots_3x1":
		return ParamSchema{
			AllowUnknownKeys: false,
			Fields: []ParamFieldSchema{
				{Name: "mode", Type: "string", Required: false, Enum: []string{"STANDARD"}, Description: "Modo padrão 3x1 (32 paradas por rolo)."},
			},
		}
	case "plinko":
		return ParamSchema{
			AllowUnknownKeys: false,
			Fields: []ParamFieldSchema{
				{Name: "mode", Type: "string", Required: false, Enum: []string{"LOW", "MEDIUM", "HIGH"}, Description: "Nível de risco da pirâmide de 8 linhas."},
			},
		}
	case "limbo":
		return ParamSchema{
			AllowUnknownKeys: false,
			Fields: []ParamFieldSchema{
				{Name: "mode", Type: "string", Required: false, Enum: []string{"TARGET_2X", "TARGET_4X", "TARGET_10X", "TARGET_25X", "TARGET_100X"}, Description: "Multiplicador alvo no Limbo (RTP 96%)."},
			},
		}
	case model.CrashModelID:
		return ParamSchema{
			AllowUnknownKeys: false,
			Fields: []ParamFieldSchema{
				{Name: "cashout_x100", Type: "integer", Required: false, MinInt: intPtr(int(model.CrashMinCashoutX100)), MaxInt: intPtr(int(model.CrashMaxX100)), Description: "Multiplicador (centésimos) em que o jogador saiu do voo; ausente = avião caiu com a aposta."},
			},
		}
	default:
		return ParamSchema{AllowUnknownKeys: false}
	}
}

func renderHintsForModel(meta model.Metadata) RenderHints {
	hints := map[string]any{
		"outcome_space_size": meta.OutcomeSpaceSize,
		"default_mode":       meta.DefaultMode,
	}
	kind := "generic_experimental"
	switch meta.ID {
	case "coinflip":
		kind = "coin_toss"
		hints["faces"] = []string{"CARA", "COROA"}
	case "dice":
		kind = "dice_d6"
		hints["sides"] = 6
	case "roulette_eu":
		kind = "european_roulette"
		hints["pockets"] = 37
		hints["colors"] = []string{"GREEN", "RED", "BLACK"}
	case "slots_3x1":
		kind = "slots_3x1"
		hints["reels"] = 3
		hints["stops_per_reel"] = 32
		hints["symbols"] = []string{"SEVEN", "DIAMOND", "BELL", "BAR", "LEMON", "CHERRY"}
	case "plinko":
		kind = "plinko_8"
		hints["rows"] = 8
		hints["buckets"] = 9
		hints["risks"] = []string{"LOW", "MEDIUM", "HIGH"}
	case "limbo":
		kind = "limbo_target"
		hints["min_x100"] = 100
		hints["max_x100"] = 960000
		hints["targets_x100"] = []int{200, 400, 1000, 2500, 10000}
	case model.CrashModelID:
		kind = "crash_curve"
		hints["min_cashout_x100"] = model.CrashMinCashoutX100
		hints["max_x100"] = model.CrashMaxX100
		hints["deferred_cashout"] = true
	}
	return RenderHints{
		RendererKind:     kind,
		ExperimentalOnly: true,
		Currency:         model.Currency,
		AnimationHints:   hints,
	}
}
