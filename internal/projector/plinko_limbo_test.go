package projector

import (
	"bytes"
	"testing"
)

func TestPlinkoAndLimboProjectorRoundtripAndRejects(t *testing.T) {
	cases := []SyntheticOutcome{
		{
			RoundID: "round-plinko-win", ModelID: "plinko", Mode: "MEDIUM",
			Label: "MEDIUM_BUCKET_1", Value: "1:LLLLLLRL", Won: true,
			StakeMinor: 1000, PayoutMinor: 3000, MultiplierNum: 300, MultiplierDen: 100,
			BetParams: BetParams{Mode: "MEDIUM"},
			Symbols:   []string{"L", "L", "L", "L", "L", "L", "R", "L"},
		},
		{
			RoundID: "round-plinko-loss", ModelID: "plinko", Mode: "MEDIUM",
			Label: "NO_WIN", Value: "4:LRLRLRLR", Won: false,
			StakeMinor: 1000, PayoutMinor: 0, MultiplierNum: 0, MultiplierDen: 100,
			BetParams: BetParams{Mode: "MEDIUM"},
			Symbols:   []string{"L", "R", "L", "R", "L", "R", "L", "R"},
		},
		{
			RoundID: "round-limbo-win", ModelID: "limbo", Mode: "TARGET_4X",
			Label: "WIN_TARGET_4X", Value: "1200:799", Won: true,
			StakeMinor: 1000, PayoutMinor: 4000, MultiplierNum: 400, MultiplierDen: 100,
			BetParams: BetParams{Mode: "TARGET_4X"},
		},
		{
			RoundID: "round-limbo-loss", ModelID: "limbo", Mode: "TARGET_10X",
			Label: "LOSS", Value: "3000:319", Won: false,
			StakeMinor: 1000, PayoutMinor: 0, MultiplierNum: 0, MultiplierDen: 100,
			BetParams: BetParams{Mode: "TARGET_10X"},
		},
	}

	for _, tc := range cases {
		raw, err := ProjectJSON(tc, ProjectOptions{Mode: PresentationNormal}, false)
		if err != nil {
			t.Fatalf("%s ProjectJSON failed: %v", tc.RoundID, err)
		}
		if _, err := ValidateRawEventBookJSON(raw); err != nil {
			t.Fatalf("%s ValidateRawEventBookJSON failed: %v", tc.RoundID, err)
		}
		raw2, err := ProjectJSON(tc, ProjectOptions{Mode: PresentationNormal}, false)
		if err != nil || !bytes.Equal(raw, raw2) {
			t.Fatalf("%s determinism check failed", tc.RoundID)
		}
	}

	// Tampered plinko bucket must fail validation
	badPlinko := cases[0]
	badPlinko.Value = "2:LLLLLLRL"
	if _, err := ProjectJSON(badPlinko, ProjectOptions{Mode: PresentationNormal}, false); err == nil {
		t.Fatal("expected error for mismatched plinko bucket vs path")
	}

	// Tampered limbo result_x100 must fail validation
	badLimbo := cases[2]
	badLimbo.Value = "1200:800"
	if _, err := ProjectJSON(badLimbo, ProjectOptions{Mode: PresentationNormal}, false); err == nil {
		t.Fatal("expected error for mismatched limbo result_x100 vs roll")
	}
}
