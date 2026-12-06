package projector

import (
	"fmt"
	"strconv"
	"strings"
)

// ValidateRawEventBookJSON executa decoding estrito (Camada A/borda) seguido de validação semântica (Camada B).
func ValidateRawEventBookJSON(raw []byte) (EventBook, error) {
	book, err := DecodeEventBookJSON(raw)
	if err != nil {
		return EventBook{}, err
	}
	if err := ValidateEventBook(book); err != nil {
		return EventBook{}, err
	}
	return book, nil
}

// ValidateEventBook verifica todas as invariantes semânticas (Camada B) além da sintaxe Draft 2020-12.
func ValidateEventBook(book EventBook) error {
	if err := validateEnvelopeMeta(book); err != nil {
		return err
	}
	profile, err := validateModelAndPresentation(book)
	if err != nil {
		return err
	}
	if err := validateSummaryAndPlayback(profile, book); err != nil {
		return err
	}
	return validateOpsSemantics(profile, book)
}

func validateEnvelopeMeta(book EventBook) error {
	if book.SchemaVersion != SchemaVersion {
		return fmt.Errorf("%w: invalid schema_version %q", ErrSchemaViolation, book.SchemaVersion)
	}
	if strings.TrimSpace(book.BookID) == "" {
		return fmt.Errorf("%w: empty book_id", ErrSchemaViolation)
	}
	if err := checkTextSafety("book_id", book.BookID); err != nil {
		return err
	}
	if book.RealMoneyEnabled || !book.ExperimentalOnly {
		return fmt.Errorf("%w: real_money_enabled must be false and experimental_only true", ErrSemanticViolation)
	}
	if book.Currency != Currency || book.CurrencyDecimals != CurrencyDecimals || book.RoundingPolicy != RoundingPolicy {
		return fmt.Errorf("%w: invalid currency/rounding policy", ErrSecretLeak)
	}
	return nil
}

func validateModelAndPresentation(book EventBook) (ModelProfile, error) {
	profile, err := LookupProfile(book.Model.ModelID)
	if err != nil {
		return ModelProfile{}, err
	}
	if book.Model.Category != profile.Category {
		return ModelProfile{}, fmt.Errorf("%w: category %q != %q", ErrSemanticViolation, book.Model.Category, profile.Category)
	}
	if !isStrictSemVer(book.Model.MathVersion) || !isStrictSemVer(book.Model.PresentationVersion) {
		return ModelProfile{}, fmt.Errorf("%w: non-SemVer version fields", ErrSchemaViolation)
	}
	if book.Model.ModelVersionTag != "v"+book.Model.MathVersion {
		return ModelProfile{}, fmt.Errorf("%w: model_version_tag %q != v%s", ErrSemanticViolation, book.Model.ModelVersionTag, book.Model.MathVersion)
	}
	if book.Model.SpecDigest != profile.SpecDigest {
		return ModelProfile{}, fmt.Errorf("%w: spec_digest mismatch for %s", ErrSemanticViolation, profile.ModelID)
	}
	if !profile.allowsMode(book.Model.Mode) {
		return ModelProfile{}, fmt.Errorf("%w: unsupported mode %q for %s", ErrInvalidBetParams, book.Model.Mode, profile.ModelID)
	}

	p := book.Presentation
	if p.SceneProfile != profile.SceneProfile {
		return ModelProfile{}, fmt.Errorf("%w: scene_profile %q != %q", ErrSemanticViolation, p.SceneProfile, profile.SceneProfile)
	}
	if p.RendererKind != "svg_dom" && p.RendererKind != "pixi_webgl" {
		return ModelProfile{}, fmt.Errorf("%w: invalid renderer_kind %q", ErrSchemaViolation, p.RendererKind)
	}
	if p.FallbackRenderer != "text_summary" && p.FallbackRenderer != "svg_dom" {
		return ModelProfile{}, fmt.Errorf("%w: invalid fallback_renderer %q", ErrSchemaViolation, p.FallbackRenderer)
	}
	if p.RendererKind == "pixi_webgl" && p.FallbackRenderer != "svg_dom" {
		return ModelProfile{}, fmt.Errorf("%w: pixi_webgl requires fallback_renderer=svg_dom", ErrSchemaViolation)
	}
	if p.AssetBundleID != profile.AssetBundleID && p.AssetBundleID != profile.SimplifiedAssetBundleID {
		return ModelProfile{}, fmt.Errorf("%w: untrusted asset_bundle_id %q", ErrSemanticViolation, p.AssetBundleID)
	}
	if len(p.MaxFPSOptions) == 0 {
		return ModelProfile{}, fmt.Errorf("%w: max_fps_options empty", ErrSchemaViolation)
	}
	for _, fps := range p.MaxFPSOptions {
		if fps != 30 && fps != 60 {
			return ModelProfile{}, fmt.Errorf("%w: invalid fps option %d", ErrSchemaViolation, fps)
		}
	}

	a := p.Accessibility
	if a.MinTouchTargetPx < MinTouchTarget || a.MinTouchTargetPx > MaxJSSafeInt {
		return ModelProfile{}, fmt.Errorf("%w: min_touch_target_px=%d out of bounds", ErrSchemaViolation, a.MinTouchTargetPx)
	}
	if !a.PrefersReducedMotionSupported || !a.AriaLiveAnnouncement || !a.ColorOnlyMeaningAvoided || a.AudioRequired {
		return ModelProfile{}, fmt.Errorf("%w: accessibility flags violate D9/V1 contract", ErrSemanticViolation)
	}
	if a.NonWebGLFallback != "svg_dom" && a.NonWebGLFallback != "text_summary" {
		return ModelProfile{}, fmt.Errorf("%w: invalid non_webgl_fallback %q", ErrSchemaViolation, a.NonWebGLFallback)
	}
	return profile, nil
}

func validateSummaryAndPlayback(profile ModelProfile, book EventBook) error {
	s := book.AuthoritativeSummary
	if strings.TrimSpace(s.RoundID) == "" || strings.TrimSpace(s.Label) == "" || strings.TrimSpace(s.Value) == "" {
		return fmt.Errorf("%w: empty round_id/label/value in authoritative_summary", ErrSchemaViolation)
	}
	if err := checkTextSafety("round_id", s.RoundID); err != nil {
		return err
	}
	if err := checkTextSafety("label", s.Label); err != nil {
		return err
	}
	if err := checkTextSafety("value", s.Value); err != nil {
		return err
	}
	if len(s.OutcomeIntegrityHash) < 16 {
		return fmt.Errorf("%w: outcome_integrity_hash length < 16", ErrSchemaViolation)
	}
	if err := checkTextSafety("outcome_integrity_hash", s.OutcomeIntegrityHash); err != nil {
		return err
	}
	if s.StakeMinor < MinStakeMinor || s.StakeMinor > profile.MaxStakeMinor || s.StakeMinor%MinStakeMinor != 0 {
		return fmt.Errorf("%w: stake_minor=%d outside model cap [%d,%d]", ErrInvalidStake, s.StakeMinor, MinStakeMinor, profile.MaxStakeMinor)
	}
	expectedPayout, err := ComputeExactPayout(s.StakeMinor, s.MultiplierNum, s.MultiplierDen)
	if err != nil {
		return err
	}
	if s.PayoutMinor != expectedPayout {
		return fmt.Errorf("%w: summary payout_minor %d != expected %d", ErrPayoutMismatch, s.PayoutMinor, expectedPayout)
	}
	rational, err := FormatRational(s.MultiplierNum, s.MultiplierDen)
	if err != nil {
		return err
	}
	if s.MultiplierRational != rational {
		return fmt.Errorf("%w: non-irreducible multiplier_rational %q (expected %q)", ErrSemanticViolation, s.MultiplierRational, rational)
	}
	if s.Won != (s.PayoutMinor > 0 && s.MultiplierNum > 0) {
		return fmt.Errorf("%w: inconsistent won flag %v vs payout %d", ErrSemanticViolation, s.Won, s.PayoutMinor)
	}

	pb := book.Playback
	if pb.ReducedMotion != "skip_motion_to_reveal" {
		return fmt.Errorf("%w: invalid reduced_motion_policy %q", ErrSchemaViolation, pb.ReducedMotion)
	}
	if pb.MaxDurationMS < MinMaxDuration || pb.MaxDurationMS > MaxDurationCap {
		return fmt.Errorf("%w: max_duration_ms=%d out of [150,5000]", ErrSchemaViolation, pb.MaxDurationMS)
	}
	if pb.InterruptionPolicy != "snap_to_authoritative_final" ||
		pb.CancellationPolicy != "abort_if_pre_reveal_else_snap_final" ||
		pb.RestartPolicy != "idempotent_replay_readonly" {
		return fmt.Errorf("%w: invalid playback recovery policy", ErrSchemaViolation)
	}
	return nil
}

func validateOpsSemantics(profile ModelProfile, book EventBook) error {
	if len(book.Ops) != MinOpsCount {
		return fmt.Errorf("%w: expected 6 ordered canonical ops, got %d", ErrSemanticViolation, len(book.Ops))
	}
	expectedOrder := []OpKind{
		OpStagePrepare, OpMotionStart, OpRevealResult,
		OpHighlightOutcome, OpPayoutBanner, OpRoundComplete,
	}
	for i, op := range book.Ops {
		if op == nil {
			return fmt.Errorf("%w: nil op at index %d", ErrSchemaViolation, i)
		}
		if op.SeqNum() != int64(i) {
			return fmt.Errorf("%w: non-contiguous seq %d at index %d", ErrSemanticViolation, op.SeqNum(), i)
		}
		if op.OpKind() != expectedOrder[i] {
			return fmt.Errorf("%w: op[%d] kind=%q != expected %q", ErrSemanticViolation, i, op.OpKind(), expectedOrder[i])
		}
	}

	prep := book.Ops[0].(StagePrepareOp)
	if prep.InitialPhase != "IDLE" {
		return fmt.Errorf("%w: stage_prepare initial_phase %q != IDLE", ErrSchemaViolation, prep.InitialPhase)
	}

	mot := book.Ops[1].(MotionStartOp)
	if mot.TargetDurationMS < MinMotionMS || mot.TargetDurationMS > MaxDurationCap || mot.TargetDurationMS > book.Playback.MaxDurationMS {
		return fmt.Errorf("%w: invalid motion_start target_duration_ms %d", ErrSemanticViolation, mot.TargetDurationMS)
	}
	if !mot.Skippable || (mot.ReducedMotionAction != "skip" && mot.ReducedMotionAction != "instant_fade") {
		return fmt.Errorf("%w: invalid motion_start skip/reduced_motion flags", ErrSchemaViolation)
	}

	rev := book.Ops[2].(RevealResultOp)
	if rev.SceneProfile != profile.SceneProfile || strings.TrimSpace(rev.AccessibleText) == "" {
		return fmt.Errorf("%w: invalid reveal_result scene_profile or accessible_text", ErrSemanticViolation)
	}
	if err := checkTextSafety("accessible_text", rev.AccessibleText); err != nil {
		return err
	}

	recon := SyntheticOutcome{
		RoundID:              book.AuthoritativeSummary.RoundID,
		ModelID:              profile.ModelID,
		ModelVersionTag:      book.Model.ModelVersionTag,
		SpecDigest:           book.Model.SpecDigest,
		Mode:                 book.Model.Mode,
		Label:                book.AuthoritativeSummary.Label,
		Value:                book.AuthoritativeSummary.Value,
		Won:                  book.AuthoritativeSummary.Won,
		StakeMinor:           book.AuthoritativeSummary.StakeMinor,
		PayoutMinor:          book.AuthoritativeSummary.PayoutMinor,
		MultiplierNum:        book.AuthoritativeSummary.MultiplierNum,
		MultiplierDen:        book.AuthoritativeSummary.MultiplierDen,
		BetParams:            prep.BetParams.Clone(),
		OutcomeIntegrityHash: book.AuthoritativeSummary.OutcomeIntegrityHash,
	}
	if err := bindRevealPayload(&recon, profile.ModelID, rev.Payload); err != nil {
		return err
	}
	if _, err := adaptModelOutcome(profile, recon, book.AuthoritativeSummary.MultiplierRational); err != nil {
		return fmt.Errorf("%w: %v", ErrSemanticViolation, err)
	}

	hl := book.Ops[3].(HighlightOutcomeOp)
	s := book.AuthoritativeSummary
	if hl.Won != s.Won || hl.RuleID != s.Label || hl.MultiplierNum != s.MultiplierNum || hl.MultiplierDen != s.MultiplierDen {
		return fmt.Errorf("%w: highlight_outcome diverges from authoritative_summary", ErrSemanticViolation)
	}
	if hl.Targets == nil {
		return fmt.Errorf("%w: highlight_outcome targets cannot be nil", ErrSchemaViolation)
	}
	for _, tgt := range hl.Targets {
		if strings.TrimSpace(tgt) == "" {
			return fmt.Errorf("%w: empty target in highlight_outcome", ErrSchemaViolation)
		}
	}

	pb := book.Ops[4].(PayoutBannerOp)
	if pb.StakeMinor != s.StakeMinor || pb.PayoutMinor != s.PayoutMinor ||
		pb.MultiplierRational != s.MultiplierRational || pb.Tier != PayoutTier(s.Won, s.MultiplierNum, s.MultiplierDen) {
		return fmt.Errorf("%w: payout_banner diverges from authoritative_summary", ErrPayoutMismatch)
	}

	rc := book.Ops[5].(RoundCompleteOp)
	if rc.AuthoritativeHash != s.OutcomeIntegrityHash {
		return fmt.Errorf("%w: round_complete authoritative_hash mismatch", ErrSemanticViolation)
	}
	switch rc.FinalState {
	case FinalStateCompletedDisplay, FinalStateCancelledBeforeReveal, FinalStateInterruptedFinalized:
	default:
		return fmt.Errorf("%w: invalid round_complete final_state %q", ErrSchemaViolation, rc.FinalState)
	}
	return nil
}

func bindRevealPayload(recon *SyntheticOutcome, modelID string, payload RevealPayload) error {
	switch modelID {
	case "coinflip":
		p, ok := payload.(CoinTossPayload)
		if !ok || p.Face != recon.Value || p.DrawIndex < 0 || p.DrawIndex > MaxJSSafeInt {
			return fmt.Errorf("%w: reveal_result coin_toss payload diverges from value", ErrSemanticViolation)
		}
		d := p.DrawIndex
		recon.DrawIndex = &d
	case "dice":
		p, ok := payload.(DiceD6Payload)
		if !ok || strconv.Itoa(p.DiceFace) != recon.Value {
			return fmt.Errorf("%w: reveal_result dice_d6 payload diverges from value", ErrSemanticViolation)
		}
	case "roulette_eu":
		p, ok := payload.(EuropeanRoulettePayload)
		if !ok || fmt.Sprintf("%d:%s", p.Pocket, p.Color) != recon.Value {
			return fmt.Errorf("%w: reveal_result european_roulette payload diverges from value", ErrSemanticViolation)
		}
	case "slots_3x1":
		p, ok := payload.(Slots3x1Payload)
		if !ok || len(p.Symbols) != 3 || len(p.ReelStops) != 3 || strings.Join(p.Symbols, "|") != recon.Value {
			return fmt.Errorf("%w: reveal_result slots_3x1 payload diverges from value", ErrSemanticViolation)
		}
		recon.Symbols = append([]string(nil), p.Symbols...)
		recon.ReelStops = append([]int(nil), p.ReelStops...)
	case "plinko":
		p, ok := payload.(Plinko8Payload)
		if !ok || len(p.Path) != 8 || fmt.Sprintf("%d:%s", p.Bucket, strings.Join(p.Path, "")) != recon.Value {
			return fmt.Errorf("%w: reveal_result plinko_8 payload diverges from value", ErrSemanticViolation)
		}
		recon.Symbols = append([]string(nil), p.Path...)
	case "limbo":
		p, ok := payload.(LimboTargetPayload)
		expectedTarget, okMode := limboTargetForMode(recon.Mode)
		if !ok || !okMode || p.TargetX100 != expectedTarget || fmt.Sprintf("%d:%d", p.Roll, p.ResultX100) != recon.Value {
			return fmt.Errorf("%w: reveal_result limbo_target payload diverges from value", ErrSemanticViolation)
		}
	default:
		return ErrUnsupportedModel
	}
	return nil
}

func isStrictSemVer(s string) bool {
	parts := strings.Split(s, ".")
	if len(parts) != 3 {
		return false
	}
	for _, p := range parts {
		if p == "" || (len(p) > 1 && p[0] == '0') {
			return false
		}
		for i := 0; i < len(p); i++ {
			if p[i] < '0' || p[i] > '9' {
				return false
			}
		}
	}
	return true
}
