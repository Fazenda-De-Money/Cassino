package projector

import (
	"bytes"
	"encoding/json"
	"fmt"
	"strings"
)

// Project projeta de forma pura e determinística um SyntheticOutcome imutável em EventBook v1.
func Project(outcome SyntheticOutcome, opts ProjectOptions) (EventBook, error) {
	in := outcome.Clone()
	if strings.TrimSpace(in.RoundID) == "" {
		return EventBook{}, fmt.Errorf("%w: round_id is required", ErrInvalidOutcome)
	}
	if err := checkTextSafety("round_id", in.RoundID); err != nil {
		return EventBook{}, err
	}

	profile, err := LookupProfile(in.ModelID)
	if err != nil {
		return EventBook{}, err
	}
	if !profile.allowsMode(in.Mode) {
		return EventBook{}, fmt.Errorf("%w: mode %q not allowed for %s", ErrInvalidBetParams, in.Mode, in.ModelID)
	}
	if in.ModelVersionTag != "" && in.ModelVersionTag != ModelVersionTag {
		return EventBook{}, fmt.Errorf("%w: model_version_tag %q != %q", ErrInvalidOutcome, in.ModelVersionTag, ModelVersionTag)
	}
	if in.SpecDigest != "" && in.SpecDigest != profile.SpecDigest {
		return EventBook{}, fmt.Errorf("%w: spec_digest mismatch for %s", ErrInvalidOutcome, in.ModelID)
	}

	if in.StakeMinor < MinStakeMinor || in.StakeMinor > profile.MaxStakeMinor || in.StakeMinor%MinStakeMinor != 0 {
		return EventBook{}, fmt.Errorf("%w: stake_minor %d outside [%d,%d]", ErrInvalidStake, in.StakeMinor, MinStakeMinor, profile.MaxStakeMinor)
	}
	expectedPayout, err := ComputeExactPayout(in.StakeMinor, in.MultiplierNum, in.MultiplierDen)
	if err != nil {
		return EventBook{}, err
	}
	if in.PayoutMinor != expectedPayout {
		return EventBook{}, fmt.Errorf("%w: got %d, expected %d", ErrPayoutMismatch, in.PayoutMinor, expectedPayout)
	}
	rational, err := FormatRational(in.MultiplierNum, in.MultiplierDen)
	if err != nil {
		return EventBook{}, err
	}

	adapted, err := adaptModelOutcome(profile, in, rational)
	if err != nil {
		return EventBook{}, err
	}
	cfg, err := resolvePresentationConfig(profile, opts)
	if err != nil {
		return EventBook{}, err
	}

	integrityHash := strings.TrimSpace(in.OutcomeIntegrityHash)
	if integrityHash == "" {
		integrityHash = DeriveOutcomeIntegrityHash(in)
	}
	if len(integrityHash) < 16 {
		return EventBook{}, fmt.Errorf("%w: outcome_integrity_hash min length is 16", ErrInvalidOutcome)
	}
	if err := checkTextSafety("outcome_integrity_hash", integrityHash); err != nil {
		return EventBook{}, err
	}

	bookID := strings.TrimSpace(opts.BookID)
	if bookID == "" {
		bookID = DeriveBookID(profile.ModelID, integrityHash)
	}
	if err := checkTextSafety("book_id", bookID); err != nil {
		return EventBook{}, err
	}

	tier := PayoutTier(in.Won, in.MultiplierNum, in.MultiplierDen)
	ops := VisualOpList{
		BuildStagePrepare(0, adapted.betParams),
		BuildMotionStart(1, profile.AnimationKey, cfg.targetDurationMS, cfg.reducedMotionAction),
		BuildRevealResult(2, profile.SceneProfile, adapted.payload, adapted.accessibleText),
		BuildHighlightOutcome(3, in.Won, in.Label, in.MultiplierNum, in.MultiplierDen, adapted.targets),
		BuildPayoutBanner(4, in.StakeMinor, in.PayoutMinor, rational, tier),
		BuildRoundComplete(5, integrityHash, cfg.finalState, cfg.canResetIdle),
	}

	book := EventBook{
		SchemaVersion:    SchemaVersion,
		BookID:           bookID,
		Synthetic:        true,
		RealMoneyEnabled: false,
		ExperimentalOnly: true,
		Currency:         Currency,
		CurrencyDecimals: CurrencyDecimals,
		RoundingPolicy:   RoundingPolicy,
		Model: ModelDescriptor{
			ModelID:             profile.ModelID,
			Category:            profile.Category,
			MathVersion:         MathVersion,
			ModelVersionTag:     ModelVersionTag,
			PresentationVersion: PresentationVersion,
			SpecDigest:          profile.SpecDigest,
			Mode:                in.Mode,
		},
		Presentation: PresentationSpec{
			RendererKind:     cfg.rendererKind,
			FallbackRenderer: cfg.fallbackRenderer,
			SceneProfile:     profile.SceneProfile,
			AssetBundleID:    cfg.assetBundleID,
			MaxFPSOptions:    append([]int(nil), cfg.maxFPSOptions...),
			Accessibility: AccessibilitySpec{
				MinTouchTargetPx:              cfg.minTouchTargetPx,
				PrefersReducedMotionSupported: true,
				NonWebGLFallback:              "svg_dom",
				AriaLiveAnnouncement:          true,
				ColorOnlyMeaningAvoided:       true,
				AudioRequired:                 false,
			},
		},
		AuthoritativeSummary: AuthoritativeSummary{
			RoundID:              in.RoundID,
			Won:                  in.Won,
			Label:                in.Label,
			Value:                in.Value,
			StakeMinor:           in.StakeMinor,
			PayoutMinor:          in.PayoutMinor,
			MultiplierNum:        in.MultiplierNum,
			MultiplierDen:        in.MultiplierDen,
			MultiplierRational:   rational,
			OutcomeIntegrityHash: integrityHash,
		},
		Playback: PlaybackSpec{
			AllowSkip:          cfg.allowSkip,
			ReducedMotion:      "skip_motion_to_reveal",
			MaxDurationMS:      cfg.maxDurationMS,
			Replayable:         cfg.replayable,
			InterruptionPolicy: "snap_to_authoritative_final",
			CancellationPolicy: "abort_if_pre_reveal_else_snap_final",
			RestartPolicy:      "idempotent_replay_readonly",
		},
		Ops: ops,
	}
	if err := ValidateEventBook(book); err != nil {
		return EventBook{}, err
	}
	return book, nil
}

// ProjectJSON projeta SyntheticOutcome e serializa EventBook v1 determinístico sem escape HTML.
func ProjectJSON(outcome SyntheticOutcome, opts ProjectOptions, indent bool) ([]byte, error) {
	book, err := Project(outcome, opts)
	if err != nil {
		return nil, err
	}
	var buf bytes.Buffer
	enc := json.NewEncoder(&buf)
	enc.SetEscapeHTML(false)
	if indent {
		enc.SetIndent("", "  ")
	}
	if err := enc.Encode(book); err != nil {
		return nil, err
	}
	return buf.Bytes(), nil
}

func adaptModelOutcome(profile ModelProfile, in SyntheticOutcome, rational string) (adaptedOutcome, error) {
	adapter, err := adapterForModel(profile.ModelID)
	if err != nil {
		return adaptedOutcome{}, err
	}
	return adapter.adapt(in, rational)
}

var forbiddenSecretSubstrings = []string{
	"server_seed", "revealed_server_seed", "seed_id", "params_digest",
	"reservation_id", "token_hash", "private_key", "api_key", "password", "bearer ",
}

var forbiddenFiatTokens = map[string]struct{}{
	"BRL": {}, "USD": {}, "EUR": {}, "PTS": {},
}

func checkTextSafety(field, val string) error {
	for i := 0; i < len(val); i++ {
		if val[i] < 0x20 || val[i] == 0x7f {
			return fmt.Errorf("%w: control character in %s", ErrSecretLeak, field)
		}
	}
	lower := strings.ToLower(val)
	for _, pat := range forbiddenSecretSubstrings {
		if strings.Contains(lower, pat) {
			return fmt.Errorf("%w: forbidden secret marker in %s", ErrSecretLeak, field)
		}
	}
	tokens := strings.FieldsFunc(val, func(r rune) bool {
		return !(r >= 'A' && r <= 'Z') && !(r >= 'a' && r <= 'z') && !(r >= '0' && r <= '9')
	})
	for _, tok := range tokens {
		if _, banned := forbiddenFiatTokens[tok]; banned {
			return fmt.Errorf("%w: forbidden currency/unit token %q in %s", ErrSecretLeak, tok, field)
		}
	}
	return nil
}
