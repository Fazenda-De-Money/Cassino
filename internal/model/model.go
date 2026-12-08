package model

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"sort"
	"sync"

	"core-zero/internal/rng"
)

const (
	// Currency identifica os créditos experimentais compatíveis com a Missão 01.
	Currency = "FCRED"
	// MinorUnitsPerCredit representa 1.00 crédito virtual = 100 unidades menores.
	MinorUnitsPerCredit int64 = 100
	// MaxStake limita o valor máximo de aposta (1.000.000 FCRED) evitando overflow de int64.
	MaxStake int64 = 100_000_000
)

var (
	ErrModelNotFound          = errors.New("model: not found")
	ErrModelAlreadyRegistered = errors.New("model: id/version already registered")
	ErrRegistryFrozen         = errors.New("model: registry is frozen and immutable (RTS 7D)")
	ErrInvalidParams          = errors.New("model: invalid or forbidden bet parameters")
	ErrInvalidStake           = errors.New("model: stake must be positive, multiple of 100 minor units, and <= MaxStake")
	ErrPayoutOverflow         = errors.New("model: payout calculation overflow")
)

// PaytableEntry define uma regra fixa de premiação e sua probabilidade exata.
type PaytableEntry struct {
	RuleID         string `json:"rule_id"`
	Description    string `json:"description"`
	ProbabilityNum int64  `json:"probability_num"`
	ProbabilityDen int64  `json:"probability_den"`
	MultiplierNum  int64  `json:"multiplier_num"`
	MultiplierDen  int64  `json:"multiplier_den"`
}

// ModeAnalytics descreve as propriedades teóricas calculadas analiticamente para um modo de aposta.
type ModeAnalytics struct {
	Mode           string  `json:"mode"`
	TheoreticalRTP float64 `json:"theoretical_rtp"`
	HouseEdge      float64 `json:"house_edge"`
	Variance       float64 `json:"variance"`
	StdDev         float64 `json:"std_dev"`
	HitFrequency   float64 `json:"hit_frequency"`
}

// Metadata contém especificação imutável, versões e metadados de auditoria de um modelo.
type Metadata struct {
	ID                  string          `json:"id"`
	Version             string          `json:"version"`
	Name                string          `json:"name"`
	Description         string          `json:"description"`
	OutcomeSpaceSize    int             `json:"outcome_space_size"`
	DistributionSummary string          `json:"distribution_summary"`
	Paytable            []PaytableEntry `json:"paytable"`
	Modes               []ModeAnalytics `json:"modes"`
	DefaultMode         string          `json:"default_mode"`
	ReelStrips          [][]string      `json:"reel_strips,omitempty"`
	SpecDigest          string          `json:"spec_digest"`
}

// Clone retorna uma cópia defensiva para preservar imutabilidade (RTS 7D).
func (m Metadata) Clone() Metadata {
	cp := m
	cp.Paytable = make([]PaytableEntry, len(m.Paytable))
	copy(cp.Paytable, m.Paytable)
	cp.Modes = make([]ModeAnalytics, len(m.Modes))
	copy(cp.Modes, m.Modes)
	if len(m.ReelStrips) > 0 {
		cp.ReelStrips = make([][]string, len(m.ReelStrips))
		for i, strip := range m.ReelStrips {
			s := make([]string, len(strip))
			copy(s, strip)
			cp.ReelStrips[i] = s
		}
	}
	return cp
}

// ValidatedParams encapsula parâmetros sanitizados e validados por allowlist.
type ValidatedParams struct {
	Mode   string `json:"mode"`
	Choice string `json:"choice,omitempty"`
	Target *int   `json:"target,omitempty"`
}

// Outcome representa o desfecho puro e verificável de uma rodada (Blind Math).
type Outcome struct {
	ModelID       string           `json:"model_id"`
	ModelVersion  string           `json:"model_version"`
	SpecDigest    string           `json:"spec_digest"`
	Mode          string           `json:"mode"`
	Label         string           `json:"label"`
	Value         string           `json:"value"`
	Symbols       []string         `json:"symbols,omitempty"`
	Won           bool             `json:"won"`
	MultiplierNum int64            `json:"multiplier_num"`
	MultiplierDen int64            `json:"multiplier_den"`
	Draws         []rng.DrawRecord `json:"draws"`
}

// MathModel define um jogo experimental puro (sem acesso a saldo, aposta, jogador ou relógio).
type MathModel interface {
	Identity() (id, version, specDigest string)
	Metadata() Metadata
	ValidateParams(params map[string]any) (ValidatedParams, error)
	Evaluate(stream rng.Stream, params ValidatedParams) (Outcome, error)
}

// ValidateStake garante que a aposta seja positiva, múltipla de 1 crédito (100 minor units) e sem risco de overflow.
func ValidateStake(stake int64) error {
	if stake <= 0 || stake > MaxStake || stake%MinorUnitsPerCredit != 0 {
		return ErrInvalidStake
	}
	return nil
}

// ComputePayout calcula o prêmio em unidades menores com aritmética inteira exata.
func ComputePayout(stake, multNum, multDen int64) (int64, error) {
	if err := ValidateStake(stake); err != nil {
		return 0, err
	}
	if multNum < 0 || multDen <= 0 {
		return 0, fmt.Errorf("model: invalid multiplier %d/%d", multNum, multDen)
	}
	if multNum == 0 {
		return 0, nil
	}
	if stake%multDen != 0 {
		return 0, fmt.Errorf("%w: stake %d not divisible by denominator %d", ErrInvalidStake, stake, multDen)
	}
	unit := stake / multDen
	if unit > math.MaxInt64/multNum {
		return 0, ErrPayoutOverflow
	}
	return unit * multNum, nil
}

func computeSpecDigest(m Metadata) string {
	payload := struct {
		ID               string          `json:"id"`
		Version          string          `json:"version"`
		OutcomeSpaceSize int             `json:"outcome_space_size"`
		Paytable         []PaytableEntry `json:"paytable"`
		ReelStrips       [][]string      `json:"reel_strips,omitempty"`
	}{
		ID:               m.ID,
		Version:          m.Version,
		OutcomeSpaceSize: m.OutcomeSpaceSize,
		Paytable:         m.Paytable,
		ReelStrips:       m.ReelStrips,
	}
	raw, _ := json.Marshal(payload)
	sum := sha256.Sum256(raw)
	return hex.EncodeToString(sum[:])
}

func checkAllowedKeys(params map[string]any, allowed ...string) error {
	allowSet := make(map[string]struct{}, len(allowed))
	for _, k := range allowed {
		allowSet[k] = struct{}{}
	}
	for k := range params {
		if _, ok := allowSet[k]; !ok {
			return fmt.Errorf("%w: forbidden parameter %q", ErrInvalidParams, k)
		}
	}
	return nil
}

func parseIntParam(v any) (int, error) {
	switch n := v.(type) {
	case int:
		return n, nil
	case int64:
		return int(n), nil
	case float64:
		if math.Trunc(n) != n || math.IsNaN(n) || math.IsInf(n, 0) {
			return 0, fmt.Errorf("%w: non-integer numeric parameter", ErrInvalidParams)
		}
		return int(n), nil
	default:
		return 0, fmt.Errorf("%w: expected integer parameter", ErrInvalidParams)
	}
}

// Registry armazena versões fixas e imutáveis dos modelos matemáticos.
type Registry struct {
	mu     sync.RWMutex
	frozen bool
	models map[string]map[string]MathModel // id -> version -> model
	latest map[string]string               // id -> latest version
}

// NewRegistry cria um registro vazio mutável até que Freeze() seja chamado.
func NewRegistry() *Registry {
	return &Registry{
		models: make(map[string]map[string]MathModel),
		latest: make(map[string]string),
	}
}

// NewDefaultRegistry cria e congela o registro padrão com os 6 modelos experimentais v1.0.0.
func NewDefaultRegistry() *Registry {
	reg := NewRegistry()
	for _, m := range []MathModel{
		NewCoinFlipModel(),
		NewDiceModel(),
		NewRouletteModel(),
		NewSlotsModel(),
		NewPlinkoModel(),
		NewLimboModel(),
		NewCrashModel(),
	} {
		if err := reg.Register(m); err != nil {
			panic(err)
		}
	}
	reg.Freeze()
	return reg
}

// Register registra um modelo versionado; falha se o registro já estiver congelado ou versão duplicada.
func (r *Registry) Register(m MathModel) error {
	if m == nil {
		return errors.New("model: nil model")
	}
	meta := m.Metadata()
	if meta.ID == "" || meta.Version == "" {
		return errors.New("model: id and version are required")
	}

	r.mu.Lock()
	defer r.mu.Unlock()
	if r.frozen {
		return ErrRegistryFrozen
	}
	if r.models[meta.ID] == nil {
		r.models[meta.ID] = make(map[string]MathModel)
	}
	if _, exists := r.models[meta.ID][meta.Version]; exists {
		return ErrModelAlreadyRegistered
	}
	r.models[meta.ID][meta.Version] = m
	r.latest[meta.ID] = meta.Version
	return nil
}

// Freeze trava permanentemente o registro contra alterações em runtime (RTS 7D).
func (r *Registry) Freeze() {
	r.mu.Lock()
	defer r.mu.Unlock()
	r.frozen = true
}

// IsFrozen informa se o registro já foi congelado.
func (r *Registry) IsFrozen() bool {
	r.mu.RLock()
	defer r.mu.RUnlock()
	return r.frozen
}

// Get retorna o modelo exato por identificador e versão.
func (r *Registry) Get(id, version string) (MathModel, error) {
	r.mu.RLock()
	defer r.mu.RUnlock()
	if version == "" {
		version = r.latest[id]
	}
	versions, ok := r.models[id]
	if !ok {
		return nil, ErrModelNotFound
	}
	m, ok := versions[version]
	if !ok {
		return nil, ErrModelNotFound
	}
	return m, nil
}

// List retorna metadados ordenados de todos os modelos registrados.
func (r *Registry) List() []Metadata {
	r.mu.RLock()
	defer r.mu.RUnlock()
	out := make([]Metadata, 0, len(r.models))
	for _, versions := range r.models {
		for _, m := range versions {
			out = append(out, m.Metadata())
		}
	}
	sort.Slice(out, func(i, j int) bool {
		if out[i].ID == out[j].ID {
			return out[i].Version < out[j].Version
		}
		return out[i].ID < out[j].ID
	})
	return out
}
