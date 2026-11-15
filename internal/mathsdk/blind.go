package mathsdk

import (
	"errors"
	"fmt"
	"strings"

	"core-zero/internal/model"
	"core-zero/internal/rng"
)

var (
	// ErrForbiddenOperationalInput indica tentativa de passar contexto do jogador/carteira/histórico ao modelo matemático.
	ErrForbiddenOperationalInput = errors.New("mathsdk: operational/player/financial fields are forbidden in Blind Math")
	// ErrForbiddenOutcomeInjection indica tentativa de injetar resultado/payout/seed no pedido de avaliação matemática.
	ErrForbiddenOutcomeInjection = errors.New("mathsdk: outcome/payout/seed injection is forbidden")
)

var forbiddenOperationalKeys = map[string]struct{}{
	"playerid":         {},
	"userid":           {},
	"sessionid":        {},
	"balance":          {},
	"availablebalance": {},
	"reservedbalance":  {},
	"walletid":         {},
	"stake":            {},
	"history":          {},
	"lossstreak":       {},
	"winstreak":        {},
	"viptier":          {},
	"behaviorprofile":  {},
	"admin":            {},
	"role":             {},
	"clientip":         {},
	"accountid":        {},
}

var forbiddenOutcomeInjectionKeys = map[string]struct{}{
	"outcome":       {},
	"result":        {},
	"payout":        {},
	"multiplier":    {},
	"multipliernum": {},
	"multiplierden": {},
	"forcewin":      {},
	"rtpoverride":   {},
	"serverseed":    {},
	"seedid":        {},
	"nonce":         {},
}

func normalizeBlindKey(k string) string {
	k = strings.ToLower(strings.TrimSpace(k))
	k = strings.ReplaceAll(k, "_", "")
	k = strings.ReplaceAll(k, "-", "")
	return k
}

// SanitizeGameIntent valida que apenas parâmetros matemáticos entrem no modelo, rejeitando
// explicitamente identificadores operacionais, saldos, históricos ou injeção de resultados (Blind Math).
func SanitizeGameIntent(raw map[string]any) (map[string]any, error) {
	clean := make(map[string]any, len(raw))
	for k, v := range raw {
		norm := normalizeBlindKey(k)
		if norm == "" {
			return nil, fmt.Errorf("%w: empty parameter key", model.ErrInvalidParams)
		}
		if _, bad := forbiddenOutcomeInjectionKeys[norm]; bad {
			return nil, fmt.Errorf("%w: %q", ErrForbiddenOutcomeInjection, k)
		}
		if _, bad := forbiddenOperationalKeys[norm]; bad {
			return nil, fmt.Errorf("%w: %q", ErrForbiddenOperationalInput, k)
		}
		clean[k] = v
	}
	return clean, nil
}

// EvaluateBlind isola o modelo matemático de qualquer contexto de carteira, jogador ou sessão:
// primeiro sanitiza a intenção matemática, depois valida por allowlist e só então consome o rng.Stream.
func EvaluateBlind(m model.MathModel, stream rng.Stream, rawParams map[string]any) (model.Outcome, model.ValidatedParams, error) {
	if m == nil {
		return model.Outcome{}, model.ValidatedParams{}, fmt.Errorf("%w: nil model", ErrSpecValidation)
	}
	if stream == nil {
		return model.Outcome{}, model.ValidatedParams{}, errors.New("mathsdk: non-nil rng.Stream is required")
	}
	clean, err := SanitizeGameIntent(rawParams)
	if err != nil {
		return model.Outcome{}, model.ValidatedParams{}, err
	}
	validated, err := m.ValidateParams(clean)
	if err != nil {
		return model.Outcome{}, model.ValidatedParams{}, err
	}
	out, err := m.Evaluate(stream, validated)
	if err != nil {
		return model.Outcome{}, model.ValidatedParams{}, err
	}
	return out, validated, nil
}
