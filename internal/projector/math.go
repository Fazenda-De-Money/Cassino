package projector

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"math"
)

// GCD calcula o máximo divisor comum positivo de forma iterativa e pura.
func GCD(a, b int64) int64 {
	if a < 0 {
		a = -a
	}
	if b < 0 {
		b = -b
	}
	for b != 0 {
		a, b = b, a%b
	}
	if a == 0 {
		return 1
	}
	return a
}

// CheckJSSafeInt garante que um inteiro cabe sem perda de precisão em Number.MAX_SAFE_INTEGER.
func CheckJSSafeInt(v int64) error {
	if v < 0 || v > MaxJSSafeInt {
		return fmt.Errorf("%w: value %d outside [0, %d]", ErrNumericSafety, v, MaxJSSafeInt)
	}
	return nil
}

// FormatRational reduz num/den pelo GCD e formata sem zeros à esquerda ("0/1" quando num==0).
func FormatRational(num, den int64) (string, error) {
	if num < 0 || den <= 0 || num > MaxJSSafeInt || den > MaxJSSafeInt {
		return "", fmt.Errorf("%w: invalid multiplier %d/%d", ErrNumericSafety, num, den)
	}
	if num == 0 {
		return "0/1", nil
	}
	g := GCD(num, den)
	return fmt.Sprintf("%d/%d", num/g, den/g), nil
}

// ComputeExactPayout aplica aritmética inteira exata compatível com model.ComputePayout e limite JS.
func ComputeExactPayout(stakeMinor, multNum, multDen int64) (int64, error) {
	if stakeMinor < MinStakeMinor || stakeMinor > MaxStakeSchema || stakeMinor%MinStakeMinor != 0 {
		return 0, fmt.Errorf("%w: stake_minor=%d", ErrInvalidStake, stakeMinor)
	}
	if multNum < 0 || multDen <= 0 || multNum > MaxJSSafeInt || multDen > MaxJSSafeInt {
		return 0, fmt.Errorf("%w: multiplier %d/%d", ErrNumericSafety, multNum, multDen)
	}
	if multNum == 0 {
		return 0, nil
	}
	if stakeMinor%multDen != 0 {
		return 0, fmt.Errorf("%w: stake %d not divisible by %d", ErrInvalidStake, stakeMinor, multDen)
	}
	unit := stakeMinor / multDen
	if unit > math.MaxInt64/multNum {
		return 0, fmt.Errorf("%w: int64 multiplication overflow", ErrNumericSafety)
	}
	payout := unit * multNum
	if err := CheckJSSafeInt(payout); err != nil {
		return 0, err
	}
	return payout, nil
}

// PayoutTier classifica visualmente o prêmio mantendo alinhamento com o contrato V1.
func PayoutTier(won bool, multNum, multDen int64) string {
	if !won || multNum <= 0 || multDen <= 0 {
		return "no_win"
	}
	if multNum >= 5*multDen {
		return "high_win"
	}
	return "standard_win"
}

// DeriveOutcomeIntegrityHash calcula um hash determinístico SHA-256 sobre a entrada sintética pura.
func DeriveOutcomeIntegrityHash(in SyntheticOutcome) string {
	payload := struct {
		SchemaVersion string    `json:"schema_version"`
		RoundID       string    `json:"round_id"`
		ModelID       string    `json:"model_id"`
		Mode          string    `json:"mode"`
		Label         string    `json:"label"`
		Value         string    `json:"value"`
		Won           bool      `json:"won"`
		StakeMinor    int64     `json:"stake_minor"`
		PayoutMinor   int64     `json:"payout_minor"`
		MultiplierNum int64     `json:"multiplier_num"`
		MultiplierDen int64     `json:"multiplier_den"`
		BetParams     BetParams `json:"bet_params"`
		Symbols       []string  `json:"symbols,omitempty"`
		ReelStops     []int     `json:"reel_stops,omitempty"`
	}{
		SchemaVersion: SchemaVersion,
		RoundID:       in.RoundID,
		ModelID:       in.ModelID,
		Mode:          in.Mode,
		Label:         in.Label,
		Value:         in.Value,
		Won:           in.Won,
		StakeMinor:    in.StakeMinor,
		PayoutMinor:   in.PayoutMinor,
		MultiplierNum: in.MultiplierNum,
		MultiplierDen: in.MultiplierDen,
		BetParams:     in.BetParams.Clone(),
		Symbols:       append([]string(nil), in.Symbols...),
		ReelStops:     append([]int(nil), in.ReelStops...),
	}
	raw, _ := json.Marshal(payload)
	sum := sha256.Sum256(raw)
	return "synth-" + hex.EncodeToString(sum[:16])
}

// DeriveBookID gera identificador estável para o EventBook baseado no modelo e hash de integridade.
func DeriveBookID(modelID, integrityHash string) string {
	sum := sha256.Sum256([]byte(modelID + ":" + integrityHash))
	return "eb-" + modelID + "-" + hex.EncodeToString(sum[:8])
}
