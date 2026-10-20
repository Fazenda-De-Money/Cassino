package verifier_test

import (
	"crypto/sha256"
	"encoding/hex"
	"testing"

	"core-zero/internal/model"
	"core-zero/internal/rng/detrng"
	"core-zero/internal/verifier"
)

func TestRegression_AUD005_VerifierRejectsEmptyDigestAndZeroNonce(t *testing.T) {
	reg := model.NewDefaultRegistry()
	const seedHex = "000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f"
	rawSeed, _ := hex.DecodeString(seedHex)
	sum := sha256.Sum256(rawSeed)
	commitHash := hex.EncodeToString(sum[:])

	m, _ := reg.Get("coinflip", "v1.0.0")
	vp, _ := m.ValidateParams(map[string]any{"choice": "CARA"})
	stream, _ := detrng.NewDeterministicStream(seedHex, "cli", 1)
	out, _ := m.Evaluate(stream, vp)
	payout, _ := model.ComputePayout(500, out.MultiplierNum, out.MultiplierDen)
	_, _, specDigest := m.Identity()

	base := verifier.VerifyInput{
		ServerSeedHex:          seedHex,
		ExpectedServerSeedHash: commitHash,
		ClientSeed:             "cli",
		Nonce:                  1,
		ModelID:                "coinflip",
		ModelVersion:           "v1.0.0",
		ExpectedSpecDigest:     specDigest,
		Stake:                  500,
		BetParams:              map[string]any{"choice": "CARA"},
		ExpectedOutcome:        out,
		ExpectedPayout:         payout,
	}

	if rep := verifier.Verify(reg, base); !rep.Valid {
		t.Fatalf("expected valid verification, got %+v", rep)
	}

	// Empty SpecDigest must be rejected
	noDigest := base
	noDigest.ExpectedSpecDigest = ""
	if rep := verifier.Verify(reg, noDigest); rep.Valid || rep.ModelDigestMatch {
		t.Fatalf("expected empty ExpectedSpecDigest to be rejected: %+v", rep)
	}

	// Empty ModelVersion must be rejected
	noVer := base
	noVer.ModelVersion = ""
	if rep := verifier.Verify(reg, noVer); rep.Valid {
		t.Fatalf("expected empty ModelVersion to be rejected: %+v", rep)
	}

	// Zero Nonce must be rejected
	zeroNonce := base
	zeroNonce.Nonce = 0
	if rep := verifier.Verify(reg, zeroNonce); rep.Valid {
		t.Fatalf("expected Nonce=0 to be rejected: %+v", rep)
	}
}
