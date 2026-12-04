package projector

import "fmt"

type resolvedPresentationConfig struct {
	rendererKind        string
	fallbackRenderer    string
	assetBundleID       string
	maxFPSOptions       []int
	minTouchTargetPx    int64
	allowSkip           bool
	replayable          bool
	maxDurationMS       int64
	targetDurationMS    int64
	reducedMotionAction string
	finalState          FinalState
	canResetIdle        bool
}

// BuildStagePrepare constrói a op canônica stage_prepare com cópia defensiva de BetParams.
func BuildStagePrepare(seq int64, params BetParams) StagePrepareOp {
	return StagePrepareOp{
		Seq:          seq,
		Kind:         OpStagePrepare,
		BetParams:    params.Clone(),
		InitialPhase: "IDLE",
	}
}

// BuildMotionStart constrói a op canônica motion_start dentro dos limites congelados.
func BuildMotionStart(seq int64, animationKey string, targetDurationMS int64, reducedAction string) MotionStartOp {
	return MotionStartOp{
		Seq:                 seq,
		Kind:                OpMotionStart,
		AnimationKey:        animationKey,
		TargetDurationMS:    targetDurationMS,
		Skippable:           true,
		ReducedMotionAction: reducedAction,
	}
}

// BuildRevealResult constrói a op canônica reveal_result para o scene_profile correspondente.
func BuildRevealResult(seq int64, sceneProfile string, payload RevealPayload, accessibleText string) RevealResultOp {
	return RevealResultOp{
		Seq:            seq,
		Kind:           OpRevealResult,
		SceneProfile:   sceneProfile,
		Payload:        cloneRevealPayload(payload),
		AccessibleText: accessibleText,
	}
}

// BuildHighlightOutcome constrói a op canônica highlight_outcome garantindo targets != nil.
func BuildHighlightOutcome(seq int64, won bool, ruleID string, multNum, multDen int64, targets []string) HighlightOutcomeOp {
	cp := make([]string, len(targets))
	copy(cp, targets)
	return HighlightOutcomeOp{
		Seq:           seq,
		Kind:          OpHighlightOutcome,
		Won:           won,
		RuleID:        ruleID,
		MultiplierNum: multNum,
		MultiplierDen: multDen,
		Targets:       cp,
	}
}

// BuildPayoutBanner constrói a op canônica payout_banner usando valores inteiros FCRED.
func BuildPayoutBanner(seq int64, stakeMinor, payoutMinor int64, rational, tier string) PayoutBannerOp {
	return PayoutBannerOp{
		Seq:                seq,
		Kind:               OpPayoutBanner,
		StakeMinor:         stakeMinor,
		PayoutMinor:        payoutMinor,
		MultiplierRational: rational,
		Tier:               tier,
	}
}

// BuildRoundComplete constrói a op terminal round_complete vinculada ao hash autoritativo.
func BuildRoundComplete(seq int64, authoritativeHash string, finalState FinalState, canResetIdle bool) RoundCompleteOp {
	return RoundCompleteOp{
		Seq:               seq,
		Kind:              OpRoundComplete,
		AuthoritativeHash: authoritativeHash,
		FinalState:        finalState,
		CanResetIdle:      canResetIdle,
	}
}

func cloneRevealPayload(p RevealPayload) RevealPayload {
	switch v := p.(type) {
	case Slots3x1Payload:
		return Slots3x1Payload{
			ReelStops: append([]int(nil), v.ReelStops...),
			Symbols:   append([]string(nil), v.Symbols...),
		}
	default:
		return p
	}
}

func resolvePresentationConfig(profile ModelProfile, opts ProjectOptions) (resolvedPresentationConfig, error) {
	mode := opts.Mode
	if mode == "" {
		mode = PresentationNormal
	}

	cfg := resolvedPresentationConfig{
		rendererKind:        profile.DefaultRendererKind,
		fallbackRenderer:    profile.DefaultFallbackRenderer,
		assetBundleID:       profile.AssetBundleID,
		maxFPSOptions:       []int{30, 60},
		minTouchTargetPx:    MinTouchTarget,
		allowSkip:           true,
		replayable:          true,
		maxDurationMS:       profile.DefaultMaxDurationMS,
		targetDurationMS:    profile.DefaultMotionMS,
		reducedMotionAction: "skip",
		finalState:          FinalStateCompletedDisplay,
		canResetIdle:        true,
	}

	switch mode {
	case PresentationNormal, PresentationReplay:
	case PresentationSimplified:
		cfg.rendererKind = "svg_dom"
		cfg.fallbackRenderer = "text_summary"
		cfg.assetBundleID = profile.SimplifiedAssetBundleID
		cfg.maxFPSOptions = []int{30}
		cfg.targetDurationMS = 300
		cfg.maxDurationMS = 800
	case PresentationReducedMotion:
		cfg.targetDurationMS = MinMotionMS
		cfg.maxDurationMS = MinMaxDuration
		cfg.reducedMotionAction = "instant_fade"
	case PresentationInterrupted:
		cfg.finalState = FinalStateInterruptedFinalized
	case PresentationCancelledPreReveal:
		cfg.finalState = FinalStateCancelledBeforeReveal
	default:
		return resolvedPresentationConfig{}, fmt.Errorf("%w: unknown presentation mode %q", ErrInvalidOption, mode)
	}

	if opts.ReducedMotionAction != "" {
		if opts.ReducedMotionAction != "skip" && opts.ReducedMotionAction != "instant_fade" {
			return resolvedPresentationConfig{}, fmt.Errorf("%w: invalid reduced_motion_action %q", ErrInvalidOption, opts.ReducedMotionAction)
		}
		cfg.reducedMotionAction = opts.ReducedMotionAction
	}
	if opts.AllowSkip != nil {
		cfg.allowSkip = *opts.AllowSkip
	}
	if opts.Replayable != nil {
		cfg.replayable = *opts.Replayable
	}
	if mode == PresentationReplay && !cfg.replayable {
		return resolvedPresentationConfig{}, fmt.Errorf("%w: replay mode requires replayable=true", ErrInvalidOption)
	}
	if opts.MinTouchTargetPx != 0 {
		if opts.MinTouchTargetPx < MinTouchTarget || opts.MinTouchTargetPx > MaxJSSafeInt {
			return resolvedPresentationConfig{}, fmt.Errorf("%w: min_touch_target_px=%d", ErrInvalidOption, opts.MinTouchTargetPx)
		}
		cfg.minTouchTargetPx = opts.MinTouchTargetPx
	}
	if opts.MaxDurationMS != 0 {
		if opts.MaxDurationMS < MinMaxDuration || opts.MaxDurationMS > MaxDurationCap {
			return resolvedPresentationConfig{}, fmt.Errorf("%w: max_duration_ms=%d", ErrInvalidOption, opts.MaxDurationMS)
		}
		cfg.maxDurationMS = opts.MaxDurationMS
	}
	if opts.TargetDurationMS != 0 {
		if opts.TargetDurationMS < MinMotionMS || opts.TargetDurationMS > MaxDurationCap {
			return resolvedPresentationConfig{}, fmt.Errorf("%w: target_duration_ms=%d", ErrInvalidOption, opts.TargetDurationMS)
		}
		cfg.targetDurationMS = opts.TargetDurationMS
	}
	if cfg.targetDurationMS > cfg.maxDurationMS {
		return resolvedPresentationConfig{}, fmt.Errorf("%w: target_duration_ms (%d) > max_duration_ms (%d)", ErrInvalidOption, cfg.targetDurationMS, cfg.maxDurationMS)
	}

	return cfg, nil
}
