package projector

import (
	"bytes"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"strconv"
	"strings"
)

var forbiddenJSONKeys = map[string]struct{}{
	"server_seed":          {},
	"revealed_server_seed": {},
	"seed_id":              {},
	"params_digest":        {},
	"reservation_id":       {},
	"token_hash":           {},
	"last_error":           {},
	"private_key":          {},
	"api_key":              {},
	"secret":               {},
	"secret_key":           {},
	"password":             {},
	"authorization":        {},
	"wallet_balance":       {},
	"balance":              {},
	"jwt":                  {},
	"bearer":               {},
}

// DecodeEventBookJSON decodifica um envelope EventBook v1 com rejeição estrita de campos extras,
// ops desconhecidas, chaves duplicadas, floats, inteiros fora de range JS e segredos.
func DecodeEventBookJSON(raw []byte) (EventBook, error) {
	if len(bytes.TrimSpace(raw)) == 0 {
		return EventBook{}, fmt.Errorf("%w: empty JSON payload", ErrSchemaViolation)
	}
	if len(raw) > MaxEventBookBytes {
		return EventBook{}, fmt.Errorf("%w: payload exceeds %d bytes", ErrSchemaViolation, MaxEventBookBytes)
	}
	if err := scanJSONSecurity(raw); err != nil {
		return EventBook{}, err
	}

	type rawPresentation struct {
		RendererKind     string          `json:"renderer_kind"`
		FallbackRenderer string          `json:"fallback_renderer"`
		SceneProfile     string          `json:"scene_profile"`
		AssetBundleID    string          `json:"asset_bundle_id"`
		MaxFPSOptions    []int           `json:"max_fps_options"`
		Accessibility    json.RawMessage `json:"accessibility"`
	}
	type rawRoot struct {
		SchemaVersion        string          `json:"schema_version"`
		BookID               string          `json:"book_id"`
		Synthetic            bool            `json:"synthetic"`
		RealMoneyEnabled     bool            `json:"real_money_enabled"`
		ExperimentalOnly     bool            `json:"experimental_only"`
		Currency             string          `json:"currency"`
		CurrencyDecimals     int             `json:"currency_decimals"`
		RoundingPolicy       string          `json:"rounding_policy"`
		Model                json.RawMessage `json:"model"`
		Presentation         json.RawMessage `json:"presentation"`
		AuthoritativeSummary json.RawMessage `json:"authoritative_summary"`
		Playback             json.RawMessage `json:"playback"`
		Ops                  VisualOpList    `json:"ops"`
	}

	var root rawRoot
	if err := decodeStrictObject(raw, &root,
		"schema_version", "book_id", "synthetic", "real_money_enabled", "experimental_only",
		"currency", "currency_decimals", "rounding_policy",
		"model", "presentation", "authoritative_summary", "playback", "ops",
	); err != nil {
		return EventBook{}, err
	}

	var mdl ModelDescriptor
	if err := decodeStrictObject(root.Model, &mdl,
		"model_id", "category", "math_version", "model_version_tag",
		"presentation_version", "spec_digest", "mode",
	); err != nil {
		return EventBook{}, err
	}

	var rp rawPresentation
	if err := decodeStrictObject(root.Presentation, &rp,
		"renderer_kind", "fallback_renderer", "scene_profile",
		"asset_bundle_id", "max_fps_options", "accessibility",
	); err != nil {
		return EventBook{}, err
	}

	var acc AccessibilitySpec
	if err := decodeStrictObject(rp.Accessibility, &acc,
		"min_touch_target_px", "prefers_reduced_motion_supported", "non_webgl_fallback",
		"aria_live_announcement", "color_only_meaning_avoided", "audio_required",
	); err != nil {
		return EventBook{}, err
	}

	var summary AuthoritativeSummary
	if err := decodeStrictObject(root.AuthoritativeSummary, &summary,
		"round_id", "won", "label", "value", "stake_minor", "payout_minor",
		"multiplier_num", "multiplier_den", "multiplier_rational", "outcome_integrity_hash",
	); err != nil {
		return EventBook{}, err
	}

	var pb PlaybackSpec
	if err := decodeStrictObject(root.Playback, &pb,
		"allow_skip", "reduced_motion_policy", "max_duration_ms",
		"replayable", "interruption_policy", "cancellation_policy", "restart_policy",
	); err != nil {
		return EventBook{}, err
	}

	return EventBook{
		SchemaVersion:    root.SchemaVersion,
		BookID:           root.BookID,
		Synthetic:        root.Synthetic,
		RealMoneyEnabled: root.RealMoneyEnabled,
		ExperimentalOnly: root.ExperimentalOnly,
		Currency:         root.Currency,
		CurrencyDecimals: root.CurrencyDecimals,
		RoundingPolicy:   root.RoundingPolicy,
		Model:            mdl,
		Presentation: PresentationSpec{
			RendererKind:     rp.RendererKind,
			FallbackRenderer: rp.FallbackRenderer,
			SceneProfile:     rp.SceneProfile,
			AssetBundleID:    rp.AssetBundleID,
			MaxFPSOptions:    rp.MaxFPSOptions,
			Accessibility:    acc,
		},
		AuthoritativeSummary: summary,
		Playback:             pb,
		Ops:                  root.Ops,
	}, nil
}

// UnmarshalJSON decodifica ops[] fazendo dispatch estrito pelo campo kind.
func (l *VisualOpList) UnmarshalJSON(data []byte) error {
	var rawOps []json.RawMessage
	if err := decodeRawSlice(data, &rawOps); err != nil {
		return err
	}
	ops := make(VisualOpList, 0, len(rawOps))
	for _, rawOp := range rawOps {
		var hdr struct {
			Kind string `json:"kind"`
		}
		if err := json.Unmarshal(rawOp, &hdr); err != nil {
			return fmt.Errorf("%w: %v", ErrSchemaViolation, err)
		}
		op, err := decodeSingleVisualOp(OpKind(hdr.Kind), rawOp)
		if err != nil {
			return err
		}
		ops = append(ops, op)
	}
	*l = ops
	return nil
}

func decodeSingleVisualOp(kind OpKind, rawOp []byte) (VisualOp, error) {
	switch kind {
	case OpStagePrepare:
		var op StagePrepareOp
		if err := decodeStrictObject(rawOp, &op, "seq", "kind", "bet_params", "initial_phase"); err != nil {
			return nil, err
		}
		return op, nil
	case OpMotionStart:
		var op MotionStartOp
		if err := decodeStrictObject(rawOp, &op, "seq", "kind", "animation_key", "target_duration_ms", "skippable", "reduced_motion_action"); err != nil {
			return nil, err
		}
		return op, nil
	case OpRevealResult:
		var rawRev struct {
			Seq            int64           `json:"seq"`
			Kind           OpKind          `json:"kind"`
			SceneProfile   string          `json:"scene_profile"`
			Payload        json.RawMessage `json:"payload"`
			AccessibleText string          `json:"accessible_text"`
		}
		if err := decodeStrictObject(rawOp, &rawRev, "seq", "kind", "scene_profile", "payload", "accessible_text"); err != nil {
			return nil, err
		}
		payload, err := decodeRevealPayload(rawRev.SceneProfile, rawRev.Payload)
		if err != nil {
			return nil, err
		}
		return RevealResultOp{
			Seq:            rawRev.Seq,
			Kind:           rawRev.Kind,
			SceneProfile:   rawRev.SceneProfile,
			Payload:        payload,
			AccessibleText: rawRev.AccessibleText,
		}, nil
	case OpHighlightOutcome:
		var op HighlightOutcomeOp
		if err := decodeStrictObject(rawOp, &op, "seq", "kind", "won", "rule_id", "multiplier_num", "multiplier_den", "targets"); err != nil {
			return nil, err
		}
		return op, nil
	case OpPayoutBanner:
		var op PayoutBannerOp
		if err := decodeStrictObject(rawOp, &op, "seq", "kind", "stake_minor", "payout_minor", "multiplier_rational", "tier"); err != nil {
			return nil, err
		}
		return op, nil
	case OpRoundComplete:
		var op RoundCompleteOp
		if err := decodeStrictObject(rawOp, &op, "seq", "kind", "authoritative_hash", "final_state", "can_reset_idle"); err != nil {
			return nil, err
		}
		return op, nil
	default:
		return nil, fmt.Errorf("%w: %q", ErrUnknownOp, kind)
	}
}

func decodeRevealPayload(sceneProfile string, raw []byte) (RevealPayload, error) {
	switch sceneProfile {
	case "coin_toss":
		var p CoinTossPayload
		if err := decodeStrictObject(raw, &p, "face", "draw_index"); err != nil {
			return nil, err
		}
		return p, nil
	case "dice_d6":
		var p DiceD6Payload
		if err := decodeStrictObject(raw, &p, "dice_face"); err != nil {
			return nil, err
		}
		return p, nil
	case "european_roulette":
		var p EuropeanRoulettePayload
		if err := decodeStrictObject(raw, &p, "pocket", "color"); err != nil {
			return nil, err
		}
		return p, nil
	case "slots_3x1":
		var p Slots3x1Payload
		if err := decodeStrictObject(raw, &p, "reel_stops", "symbols"); err != nil {
			return nil, err
		}
		return p, nil
	case "plinko_8":
		var p Plinko8Payload
		if err := decodeStrictObject(raw, &p, "path", "bucket"); err != nil {
			return nil, err
		}
		return p, nil
	case "limbo_target":
		var p LimboTargetPayload
		if err := decodeStrictObject(raw, &p, "roll", "result_x100", "target_x100"); err != nil {
			return nil, err
		}
		return p, nil
	default:
		return nil, fmt.Errorf("%w: unsupported scene_profile %q", ErrSchemaViolation, sceneProfile)
	}
}

func decodeStrictObject(raw []byte, dst any, required ...string) error {
	var top map[string]json.RawMessage
	if err := json.Unmarshal(raw, &top); err != nil || top == nil {
		return fmt.Errorf("%w: expected JSON object", ErrSchemaViolation)
	}
	for _, key := range required {
		if val, ok := top[key]; !ok || bytes.Equal(bytes.TrimSpace(val), []byte("null")) {
			return fmt.Errorf("%w: missing required field %q", ErrSchemaViolation, key)
		}
	}
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.DisallowUnknownFields()
	if err := dec.Decode(dst); err != nil {
		if errors.Is(err, ErrUnknownOp) || errors.Is(err, ErrUnknownField) ||
			errors.Is(err, ErrSchemaViolation) || errors.Is(err, ErrNumericSafety) ||
			errors.Is(err, ErrDuplicateKey) || errors.Is(err, ErrSecretLeak) {
			return err
		}
		if strings.Contains(err.Error(), "unknown field") {
			return fmt.Errorf("%w: %v", ErrUnknownField, err)
		}
		return fmt.Errorf("%w: %v", ErrSchemaViolation, err)
	}
	return nil
}

func decodeRawSlice(raw []byte, dst *[]json.RawMessage) error {
	trimmed := bytes.TrimSpace(raw)
	if len(trimmed) == 0 || trimmed[0] != '[' {
		return fmt.Errorf("%w: ops must be a JSON array", ErrSchemaViolation)
	}
	if err := json.Unmarshal(trimmed, dst); err != nil {
		return fmt.Errorf("%w: %v", ErrSchemaViolation, err)
	}
	return nil
}

func scanJSONSecurity(raw []byte) error {
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.UseNumber()
	if err := scanValue(dec, 0); err != nil {
		return err
	}
	if _, err := dec.Token(); !errors.Is(err, io.EOF) {
		return fmt.Errorf("%w: trailing JSON tokens", ErrSchemaViolation)
	}
	return nil
}

func scanValue(dec *json.Decoder, depth int) error {
	if depth > MaxJSONDepth {
		return fmt.Errorf("%w: JSON nesting depth exceeds %d", ErrSchemaViolation, MaxJSONDepth)
	}
	tok, err := dec.Token()
	if err != nil {
		return fmt.Errorf("%w: malformed JSON token", ErrSchemaViolation)
	}
	switch v := tok.(type) {
	case json.Delim:
		if v == '{' {
			seen := make(map[string]struct{})
			for dec.More() {
				kTok, err := dec.Token()
				if err != nil {
					return fmt.Errorf("%w: malformed object key", ErrSchemaViolation)
				}
				key, ok := kTok.(string)
				if !ok {
					return fmt.Errorf("%w: non-string object key", ErrSchemaViolation)
				}
				if _, dup := seen[key]; dup {
					return fmt.Errorf("%w: %q", ErrDuplicateKey, key)
				}
				seen[key] = struct{}{}
				norm := strings.ToLower(strings.TrimSpace(key))
				if _, forbidden := forbiddenJSONKeys[norm]; forbidden {
					return fmt.Errorf("%w: forbidden key %q", ErrSecretLeak, key)
				}
				if err := scanValue(dec, depth+1); err != nil {
					return err
				}
			}
			end, err := dec.Token()
			if err != nil || end != json.Delim('}') {
				return fmt.Errorf("%w: unclosed JSON object", ErrSchemaViolation)
			}
		} else if v == '[' {
			for dec.More() {
				if err := scanValue(dec, depth+1); err != nil {
					return err
				}
			}
			end, err := dec.Token()
			if err != nil || end != json.Delim(']') {
				return fmt.Errorf("%w: unclosed JSON array", ErrSchemaViolation)
			}
		}
	case nil:
		return fmt.Errorf("%w: null literal not allowed in EventBook v1", ErrSchemaViolation)
	case json.Number:
		s := v.String()
		if strings.ContainsAny(s, ".eE") {
			return fmt.Errorf("%w: non-integer JSON number %q", ErrNumericSafety, s)
		}
		n, err := strconv.ParseInt(s, 10, 64)
		if err != nil || n < 0 || n > MaxJSSafeInt {
			return fmt.Errorf("%w: JSON number %q outside safe uint range [0,%d]", ErrNumericSafety, s, MaxJSSafeInt)
		}
	}
	return nil
}
