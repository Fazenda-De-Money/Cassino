package projector

// Constantes congeladas do contrato EventBook v1 e limites numéricos seguros.
const (
	SchemaVersion         = "event-book-v1"
	Currency              = "FCRED"
	CurrencyDecimals      = 2
	RoundingPolicy        = "HALF_EVEN"
	MathVersion           = "1.0.0"
	ModelVersionTag       = "v1.0.0"
	PresentationVersion   = "1.0.0"
	MinStakeMinor   int64 = 100
	MaxStakeSchema  int64 = 100_000_000
	MaxJSSafeInt    int64 = 9_007_199_254_740_991
	MinTouchTarget  int64 = 44
	MinMaxDuration  int64 = 150
	MaxDurationCap  int64 = 5000
	MinMotionMS     int64 = 1
	MaxOpsCount           = 16
	MinOpsCount           = 6
	MaxEventBookBytes     = 64 * 1024
	MaxJSONDepth          = 16
)

// PresentationMode define o perfil de exibição visual sem alterar a matemática da rodada.
type PresentationMode string

const (
	PresentationNormal             PresentationMode = "normal"
	PresentationSimplified         PresentationMode = "simplified"
	PresentationReducedMotion      PresentationMode = "reduced_motion"
	PresentationInterrupted        PresentationMode = "interrupted"
	PresentationCancelledPreReveal PresentationMode = "cancelled_pre_reveal"
	PresentationReplay             PresentationMode = "replay"
)

// OpKind identifica exclusivamente as seis operações canônicas previstas no VisualOp v1.
type OpKind string

const (
	OpStagePrepare     OpKind = "stage_prepare"
	OpMotionStart      OpKind = "motion_start"
	OpRevealResult     OpKind = "reveal_result"
	OpHighlightOutcome OpKind = "highlight_outcome"
	OpPayoutBanner     OpKind = "payout_banner"
	OpRoundComplete    OpKind = "round_complete"
)

// FinalState define os estados terminais permitidos para round_complete.
type FinalState string

const (
	FinalStateCompletedDisplay      FinalState = "COMPLETED_DISPLAY"
	FinalStateCancelledBeforeReveal FinalState = "CANCELLED_BEFORE_REVEAL"
	FinalStateInterruptedFinalized  FinalState = "INTERRUPTED_FINALIZED"
)

// BetParams representa a allowlist fechada de parâmetros de entrada exibidos na preparação da cena.
type BetParams struct {
	Mode   string `json:"mode,omitempty"`
	Choice string `json:"choice,omitempty"`
	Target *int   `json:"target,omitempty"`
	Number *int   `json:"number,omitempty"`
}

// Clone retorna cópia defensiva para impedir mutação compartilhada de ponteiros.
func (b BetParams) Clone() BetParams {
	cp := BetParams{Mode: b.Mode, Choice: b.Choice}
	if b.Target != nil {
		v := *b.Target
		cp.Target = &v
	}
	if b.Number != nil {
		v := *b.Number
		cp.Number = &v
	}
	return cp
}

// SyntheticOutcome contém um resultado educacional pré-resolvido (imutável durante toda a projeção).
type SyntheticOutcome struct {
	RoundID              string
	ModelID              string
	ModelVersionTag      string
	SpecDigest           string
	Mode                 string
	Label                string
	Value                string
	Won                  bool
	StakeMinor           int64
	PayoutMinor          int64
	MultiplierNum        int64
	MultiplierDen        int64
	BetParams            BetParams
	DrawIndex            *int64
	Symbols              []string
	ReelStops            []int
	OutcomeIntegrityHash string
}

// Clone cria cópia defensiva integral de SyntheticOutcome preservando a entrada do chamador.
func (o SyntheticOutcome) Clone() SyntheticOutcome {
	cp := o
	cp.BetParams = o.BetParams.Clone()
	if o.DrawIndex != nil {
		v := *o.DrawIndex
		cp.DrawIndex = &v
	}
	if o.Symbols != nil {
		cp.Symbols = append([]string(nil), o.Symbols...)
	}
	if o.ReelStops != nil {
		cp.ReelStops = append([]int(nil), o.ReelStops...)
	}
	return cp
}

// ProjectOptions configura variantes determinísticas de exibição (normal, simplificada, reduced motion, etc.).
type ProjectOptions struct {
	BookID              string
	Mode                PresentationMode
	ReducedMotionAction string
	AllowSkip           *bool
	Replayable          *bool
	MaxDurationMS       int64
	TargetDurationMS    int64
	MinTouchTargetPx    int64
}

// EventBook é o envelope raiz EventBook v1 sem segredos, floats monetários ou IO.
type EventBook struct {
	SchemaVersion        string               `json:"schema_version"`
	BookID               string               `json:"book_id"`
	Synthetic            bool                 `json:"synthetic"`
	RealMoneyEnabled     bool                 `json:"real_money_enabled"`
	ExperimentalOnly     bool                 `json:"experimental_only"`
	Currency             string               `json:"currency"`
	CurrencyDecimals     int                  `json:"currency_decimals"`
	RoundingPolicy       string               `json:"rounding_policy"`
	Model                ModelDescriptor      `json:"model"`
	Presentation         PresentationSpec     `json:"presentation"`
	AuthoritativeSummary AuthoritativeSummary `json:"authoritative_summary"`
	Playback             PlaybackSpec         `json:"playback"`
	Ops                  VisualOpList         `json:"ops"`
}

type ModelDescriptor struct {
	ModelID             string `json:"model_id"`
	Category            string `json:"category"`
	MathVersion         string `json:"math_version"`
	ModelVersionTag     string `json:"model_version_tag"`
	PresentationVersion string `json:"presentation_version"`
	SpecDigest          string `json:"spec_digest"`
	Mode                string `json:"mode"`
}

type PresentationSpec struct {
	RendererKind     string            `json:"renderer_kind"`
	FallbackRenderer string            `json:"fallback_renderer"`
	SceneProfile     string            `json:"scene_profile"`
	AssetBundleID    string            `json:"asset_bundle_id"`
	MaxFPSOptions    []int             `json:"max_fps_options"`
	Accessibility    AccessibilitySpec `json:"accessibility"`
}

type AccessibilitySpec struct {
	MinTouchTargetPx              int64  `json:"min_touch_target_px"`
	PrefersReducedMotionSupported bool   `json:"prefers_reduced_motion_supported"`
	NonWebGLFallback              string `json:"non_webgl_fallback"`
	AriaLiveAnnouncement          bool   `json:"aria_live_announcement"`
	ColorOnlyMeaningAvoided       bool   `json:"color_only_meaning_avoided"`
	AudioRequired                 bool   `json:"audio_required"`
}

type AuthoritativeSummary struct {
	RoundID              string `json:"round_id"`
	Won                  bool   `json:"won"`
	Label                string `json:"label"`
	Value                string `json:"value"`
	StakeMinor           int64  `json:"stake_minor"`
	PayoutMinor          int64  `json:"payout_minor"`
	MultiplierNum        int64  `json:"multiplier_num"`
	MultiplierDen        int64  `json:"multiplier_den"`
	MultiplierRational   string `json:"multiplier_rational"`
	OutcomeIntegrityHash string `json:"outcome_integrity_hash"`
}

type PlaybackSpec struct {
	AllowSkip          bool   `json:"allow_skip"`
	ReducedMotion      string `json:"reduced_motion_policy"`
	MaxDurationMS      int64  `json:"max_duration_ms"`
	Replayable         bool   `json:"replayable"`
	InterruptionPolicy string `json:"interruption_policy"`
	CancellationPolicy string `json:"cancellation_policy"`
	RestartPolicy      string `json:"restart_policy"`
}

// VisualOp representa uma operação canônica fechada do contrato visual-op-v1.
type VisualOp interface {
	SeqNum() int64
	OpKind() OpKind
	isVisualOp()
}

// VisualOpList encapsula as operações sequenciais tipadas e suporta decoding estrito.
type VisualOpList []VisualOp

type StagePrepareOp struct {
	Seq          int64     `json:"seq"`
	Kind         OpKind    `json:"kind"`
	BetParams    BetParams `json:"bet_params"`
	InitialPhase string    `json:"initial_phase"`
}

func (o StagePrepareOp) SeqNum() int64  { return o.Seq }
func (o StagePrepareOp) OpKind() OpKind { return o.Kind }
func (StagePrepareOp) isVisualOp()      {}

type MotionStartOp struct {
	Seq                 int64  `json:"seq"`
	Kind                OpKind `json:"kind"`
	AnimationKey        string `json:"animation_key"`
	TargetDurationMS    int64  `json:"target_duration_ms"`
	Skippable           bool   `json:"skippable"`
	ReducedMotionAction string `json:"reduced_motion_action"`
}

func (o MotionStartOp) SeqNum() int64  { return o.Seq }
func (o MotionStartOp) OpKind() OpKind { return o.Kind }
func (MotionStartOp) isVisualOp()      {}

// RevealPayload representa os payloads fechados de reveal_result por scene_profile.
type RevealPayload interface {
	isRevealPayload()
}

type CoinTossPayload struct {
	Face      string `json:"face"`
	DrawIndex int64  `json:"draw_index"`
}

func (CoinTossPayload) isRevealPayload() {}

type DiceD6Payload struct {
	DiceFace int `json:"dice_face"`
}

func (DiceD6Payload) isRevealPayload() {}

type EuropeanRoulettePayload struct {
	Pocket int    `json:"pocket"`
	Color  string `json:"color"`
}

func (EuropeanRoulettePayload) isRevealPayload() {}

type Slots3x1Payload struct {
	ReelStops []int    `json:"reel_stops"`
	Symbols   []string `json:"symbols"`
}

func (Slots3x1Payload) isRevealPayload() {}

type Plinko8Payload struct {
	Path   []string `json:"path"`
	Bucket int      `json:"bucket"`
}

func (Plinko8Payload) isRevealPayload() {}

type LimboTargetPayload struct {
	Roll       int   `json:"roll"`
	ResultX100 int64 `json:"result_x100"`
	TargetX100 int64 `json:"target_x100"`
}

func (LimboTargetPayload) isRevealPayload() {}

type RevealResultOp struct {
	Seq            int64         `json:"seq"`
	Kind           OpKind        `json:"kind"`
	SceneProfile   string        `json:"scene_profile"`
	Payload        RevealPayload `json:"payload"`
	AccessibleText string        `json:"accessible_text"`
}

func (o RevealResultOp) SeqNum() int64  { return o.Seq }
func (o RevealResultOp) OpKind() OpKind { return o.Kind }
func (RevealResultOp) isVisualOp()      {}

type HighlightOutcomeOp struct {
	Seq           int64    `json:"seq"`
	Kind          OpKind   `json:"kind"`
	Won           bool     `json:"won"`
	RuleID        string   `json:"rule_id"`
	MultiplierNum int64    `json:"multiplier_num"`
	MultiplierDen int64    `json:"multiplier_den"`
	Targets       []string `json:"targets"`
}

func (o HighlightOutcomeOp) SeqNum() int64  { return o.Seq }
func (o HighlightOutcomeOp) OpKind() OpKind { return o.Kind }
func (HighlightOutcomeOp) isVisualOp()      {}

type PayoutBannerOp struct {
	Seq                int64  `json:"seq"`
	Kind               OpKind `json:"kind"`
	StakeMinor         int64  `json:"stake_minor"`
	PayoutMinor        int64  `json:"payout_minor"`
	MultiplierRational string `json:"multiplier_rational"`
	Tier               string `json:"tier"`
}

func (o PayoutBannerOp) SeqNum() int64  { return o.Seq }
func (o PayoutBannerOp) OpKind() OpKind { return o.Kind }
func (PayoutBannerOp) isVisualOp()      {}

type RoundCompleteOp struct {
	Seq               int64      `json:"seq"`
	Kind              OpKind     `json:"kind"`
	AuthoritativeHash string     `json:"authoritative_hash"`
	FinalState        FinalState `json:"final_state"`
	CanResetIdle      bool       `json:"can_reset_idle"`
}

func (o RoundCompleteOp) SeqNum() int64  { return o.Seq }
func (o RoundCompleteOp) OpKind() OpKind { return o.Kind }
func (RoundCompleteOp) isVisualOp()      {}
