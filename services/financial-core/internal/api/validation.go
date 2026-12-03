package api

import (
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"net/http"
	"strconv"
	"strings"
	"unicode/utf8"
)

const (
	maxIdentifierRunes  = 128
	maxCurrencyRunes    = 16
	maxTextRunes        = 512
	maxMetadataDepth    = 6
	maxMetadataEntries  = 64
	maxMetadataBytes    = 16 * 1024
	maxIdemKeyRunes     = 256
)

var errBoundaryValidation = errors.New("request failed boundary validation")

// rejectMalformedJSONText rejeita UTF-8 inválido, bytes NUL e escapes \u0000 ou surrogates UTF-16 desemparelhados.
func rejectMalformedJSONText(raw []byte) error {
	if !utf8.Valid(raw) {
		return fmt.Errorf("%w: invalid UTF-8 encoding", errBoundaryValidation)
	}
	inString := false
	for i := 0; i < len(raw); i++ {
		b := raw[i]
		if b == 0 {
			return fmt.Errorf("%w: null byte is not allowed", errBoundaryValidation)
		}
		if !inString {
			if b == '"' {
				inString = true
			}
			continue
		}
		if b == '\\' {
			if i+1 >= len(raw) {
				return fmt.Errorf("%w: incomplete escape sequence", errBoundaryValidation)
			}
			next := raw[i+1]
			if next != 'u' {
				i++
				continue
			}
			if i+6 > len(raw) {
				return fmt.Errorf("%w: truncated unicode escape", errBoundaryValidation)
			}
			u1, err := strconv.ParseUint(string(raw[i+2:i+6]), 16, 16)
			if err != nil {
				return fmt.Errorf("%w: invalid unicode escape", errBoundaryValidation)
			}
			if u1 == 0 {
				return fmt.Errorf("%w: null unicode escape \\u0000 is not allowed", errBoundaryValidation)
			}
			if u1 >= 0xDC00 && u1 <= 0xDFFF {
				return fmt.Errorf("%w: unpaired UTF-16 low surrogate", errBoundaryValidation)
			}
			if u1 >= 0xD800 && u1 <= 0xDBFF {
				if i+12 > len(raw) || raw[i+6] != '\\' || raw[i+7] != 'u' {
					return fmt.Errorf("%w: unpaired UTF-16 high surrogate", errBoundaryValidation)
				}
				u2, err := strconv.ParseUint(string(raw[i+8:i+12]), 16, 16)
				if err != nil || u2 < 0xDC00 || u2 > 0xDFFF {
					return fmt.Errorf("%w: invalid UTF-16 surrogate pair", errBoundaryValidation)
				}
				i += 11
				continue
			}
			i += 5
			continue
		}
		if b == '"' {
			inString = false
		}
	}
	return nil
}

func validateCleanString(label, value string, maxRunes int, allowNewlines bool) error {
	if !utf8.ValidString(value) {
		return fmt.Errorf("%s must be valid UTF-8", label)
	}
	if utf8.RuneCountInString(value) > maxRunes {
		return fmt.Errorf("%s exceeds max length of %d characters", label, maxRunes)
	}
	for _, r := range value {
		if r == 0 || r == utf8.RuneError || r == 0x7F {
			return fmt.Errorf("%s contains invalid control character", label)
		}
		if r < 0x20 {
			if allowNewlines && (r == '\t' || r == '\n' || r == '\r') {
				continue
			}
			return fmt.Errorf("%s contains forbidden control character", label)
		}
	}
	return nil
}

func validateCurrencyCode(raw string, required bool) error {
	trimmed := strings.TrimSpace(raw)
	if trimmed == "" {
		if required {
			return errors.New("currency is required")
		}
		return nil
	}
	if len(trimmed) < 2 || len(trimmed) > maxCurrencyRunes {
		return fmt.Errorf("currency must be 2..%d ASCII characters", maxCurrencyRunes)
	}
	for i := 0; i < len(trimmed); i++ {
		c := trimmed[i]
		isValid := (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z') || (c >= '0' && c <= '9') || c == '_' || c == '-'
		if !isValid {
			return errors.New("currency must contain only alphanumeric, underscore or hyphen characters")
		}
	}
	return nil
}

func validateMetadata(meta map[string]any) error {
	if len(meta) == 0 {
		return nil
	}
	count := 0
	if err := walkMetadataValue(meta, 0, &count); err != nil {
		return err
	}
	encoded, err := json.Marshal(meta)
	if err != nil {
		return errors.New("metadata must be valid JSON")
	}
	if len(encoded) > maxMetadataBytes {
		return fmt.Errorf("metadata exceeds max serialized size of %d bytes", maxMetadataBytes)
	}
	return nil
}

func walkMetadataValue(val any, depth int, count *int) error {
	if depth > maxMetadataDepth {
		return fmt.Errorf("metadata nesting exceeds max depth of %d", maxMetadataDepth)
	}
	*count++
	if *count > maxMetadataEntries {
		return fmt.Errorf("metadata exceeds max %d entries", maxMetadataEntries)
	}
	switch v := val.(type) {
	case nil, bool:
		return nil
	case string:
		return validateCleanString("metadata value", v, maxTextRunes, true)
	case float64:
		if math.IsNaN(v) || math.IsInf(v, 0) {
			return errors.New("metadata numeric value must be finite")
		}
		return nil
	case json.Number:
		return validateCleanString("metadata number", v.String(), 64, false)
	case map[string]any:
		for k, child := range v {
			if err := validateCleanString("metadata key", k, maxIdentifierRunes, false); err != nil {
				return err
			}
			if err := walkMetadataValue(child, depth+1, count); err != nil {
				return err
			}
		}
		return nil
	case []any:
		for _, item := range v {
			if err := walkMetadataValue(item, depth+1, count); err != nil {
				return err
			}
		}
		return nil
	default:
		return errors.New("unsupported metadata value type")
	}
}

func validateHeaderIdempotencyKey(r *http.Request) error {
	key := r.Header.Get("Idempotency-Key")
	if key == "" {
		return nil
	}
	return validateCleanString("Idempotency-Key", key, maxIdemKeyRunes, false)
}

func validateHTTPInputs(w http.ResponseWriter, r *http.Request, ownerID, currency, refID, textField string, meta map[string]any) bool {
	if err := validateHeaderIdempotencyKey(r); err != nil {
		writeError(w, http.StatusBadRequest, "validation", err.Error())
		return false
	}
	if ownerID != "" {
		if err := validateCleanString("owner_id", ownerID, maxIdentifierRunes, false); err != nil {
			writeError(w, http.StatusBadRequest, "validation", err.Error())
			return false
		}
	}
	if err := validateCurrencyCode(currency, false); err != nil {
		writeError(w, http.StatusBadRequest, "validation", err.Error())
		return false
	}
	if refID != "" {
		if err := validateCleanString("reference_id", refID, maxIdentifierRunes, false); err != nil {
			writeError(w, http.StatusBadRequest, "validation", err.Error())
			return false
		}
	}
	if textField != "" {
		if err := validateCleanString("text", textField, maxTextRunes, true); err != nil {
			writeError(w, http.StatusBadRequest, "validation", err.Error())
			return false
		}
	}
	if err := validateMetadata(meta); err != nil {
		writeError(w, http.StatusBadRequest, "validation", err.Error())
		return false
	}
	return true
}
