package verifier

import (
	"crypto/sha256"
	"crypto/subtle"
	"encoding/hex"
	"fmt"
	"reflect"

	"core-zero/internal/model"
	"core-zero/internal/rng"
)

// VerifyInput contém todos os dados públicos e a semente revelada após rotação.
type VerifyInput struct {
	ServerSeedHex          string
	ExpectedServerSeedHash string
	ClientSeed             string
	Nonce                  uint64
	ModelID                string
	ModelVersion           string
	ExpectedSpecDigest     string
	Stake                  int64
	BetParams              map[string]any
	ExpectedOutcome        model.Outcome
	ExpectedPayout         int64
}

// Report detalha cada etapa da verificação criptográfica e matemática independente.
type Report struct {
	Valid               bool   `json:"valid"`
	SeedCommitmentMatch bool   `json:"seed_commitment_match"`
	ModelDigestMatch    bool   `json:"model_digest_match"`
	DrawsMatch          bool   `json:"draws_match"`
	OutcomeMatch        bool   `json:"outcome_match"`
	PayoutMatch         bool   `json:"payout_match"`
	Error               string `json:"error,omitempty"`
}

// Verify executa a auditoria independente sem estado (commit-reveal + HMAC-SHA256 + modelo + payout).
func Verify(reg *model.Registry, in VerifyInput) Report {
	var rep Report

	if reg == nil {
		rep.Error = "model registry is required"
		return rep
	}
	if in.Nonce == 0 {
		rep.Error = "nonce must be >= 1"
		return rep
	}
	if in.ModelVersion == "" {
		rep.Error = "model_version is required for deterministic verification"
		return rep
	}
	if in.ExpectedSpecDigest == "" {
		rep.Error = "expected_spec_digest is required"
		return rep
	}

	rawSeed, err := hex.DecodeString(in.ServerSeedHex)
	if err != nil || len(rawSeed) != 32 {
		rep.Error = "invalid revealed server seed hex"
		return rep
	}
	sum := sha256.Sum256(rawSeed)
	gotHash := hex.EncodeToString(sum[:])
	if subtle.ConstantTimeCompare([]byte(gotHash), []byte(in.ExpectedServerSeedHash)) != 1 {
		rep.Error = fmt.Sprintf("server seed commitment mismatch: got %s want %s", gotHash, in.ExpectedServerSeedHash)
		return rep
	}
	rep.SeedCommitmentMatch = true

	m, err := reg.Get(in.ModelID, in.ModelVersion)
	if err != nil {
		rep.Error = fmt.Sprintf("model lookup failed: %v", err)
		return rep
	}
	_, _, specDigest := m.Identity()
	if subtle.ConstantTimeCompare([]byte(specDigest), []byte(in.ExpectedSpecDigest)) != 1 {
		rep.Error = fmt.Sprintf("model spec_digest mismatch: got %s want %s", specDigest, in.ExpectedSpecDigest)
		return rep
	}
	rep.ModelDigestMatch = true

	stream, err := rng.NewHMACStream(rawSeed, in.ClientSeed, in.Nonce)
	if err != nil {
		rep.Error = fmt.Sprintf("stream reconstruction failed: %v", err)
		return rep
	}
	validated, err := m.ValidateParams(in.BetParams)
	if err != nil {
		rep.Error = fmt.Sprintf("bet params invalid: %v", err)
		return rep
	}
	gotOutcome, err := m.Evaluate(stream, validated)
	if err != nil {
		rep.Error = fmt.Sprintf("model evaluation failed: %v", err)
		return rep
	}

	if !reflect.DeepEqual(gotOutcome.Draws, in.ExpectedOutcome.Draws) {
		rep.Error = "rng draws mismatch"
		return rep
	}
	rep.DrawsMatch = true

	if gotOutcome.Label != in.ExpectedOutcome.Label ||
		gotOutcome.Value != in.ExpectedOutcome.Value ||
		gotOutcome.Won != in.ExpectedOutcome.Won ||
		gotOutcome.MultiplierNum != in.ExpectedOutcome.MultiplierNum ||
		gotOutcome.MultiplierDen != in.ExpectedOutcome.MultiplierDen ||
		!reflect.DeepEqual(gotOutcome.Symbols, in.ExpectedOutcome.Symbols) {
		rep.Error = fmt.Sprintf("outcome mismatch: got (%s,%s,%v) want (%s,%s,%v)",
			gotOutcome.Label, gotOutcome.Value, gotOutcome.Won,
			in.ExpectedOutcome.Label, in.ExpectedOutcome.Value, in.ExpectedOutcome.Won)
		return rep
	}
	rep.OutcomeMatch = true

	gotPayout, err := model.ComputePayout(in.Stake, gotOutcome.MultiplierNum, gotOutcome.MultiplierDen)
	if err != nil {
		rep.Error = fmt.Sprintf("payout calculation failed: %v", err)
		return rep
	}
	if gotPayout != in.ExpectedPayout {
		rep.Error = fmt.Sprintf("payout mismatch: got %d want %d", gotPayout, in.ExpectedPayout)
		return rep
	}
	rep.PayoutMatch = true
	rep.Valid = true
	return rep
}
