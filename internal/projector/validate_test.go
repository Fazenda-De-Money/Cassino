package projector

import (
	"bytes"
	"errors"
	"os"
	"path/filepath"
	"strings"
	"testing"
)

func loadFrozenFixture(t *testing.T, name string) []byte {
	t.Helper()
	raw, err := os.ReadFile(filepath.Join("..", "..", "contracts", "presentation-fixtures", name))
	if err != nil {
		t.Fatalf("read fixture %s: %v", name, err)
	}
	return raw
}

func TestValidateFrozenFixturesPositive(t *testing.T) {
	fixtures := []string{
		"coinflip-win.fixture.json",
		"coinflip-loss.fixture.json",
		"dice-exact-win.fixture.json",
		"dice-high-loss.fixture.json",
		"roulette-red-win.fixture.json",
		"roulette-zero-loss.fixture.json",
		"slots-double-cherry-win.fixture.json",
		"slots-no-win-loss.fixture.json",
	}
	for _, name := range fixtures {
		t.Run(name, func(t *testing.T) {
			raw := loadFrozenFixture(t, name)
			book, err := ValidateRawEventBookJSON(raw)
			if err != nil {
				t.Fatalf("expected valid frozen fixture %s, got: %v", name, err)
			}
			if !book.Synthetic || book.RealMoneyEnabled || !book.ExperimentalOnly || book.Currency != "FCRED" {
				t.Fatalf("unexpected envelope flags in %s", name)
			}
		})
	}
}

func TestValidateRawEventBookJSON_RejectedInputs(t *testing.T) {
	baseCoin := loadFrozenFixture(t, "coinflip-win.fixture.json")
	baseRoulette := loadFrozenFixture(t, "roulette-red-win.fixture.json")
	baseSlots := loadFrozenFixture(t, "slots-double-cherry-win.fixture.json")

	cases := []struct {
		name    string
		payload []byte
		wantErr error
	}{
		{
			name:    "empty payload",
			payload: []byte("   "),
			wantErr: ErrSchemaViolation,
		},
		{
			name:    "unknown root field",
			payload: bytes.Replace(baseCoin, []byte(`"synthetic": true,`), []byte(`"synthetic": true, "extra_field": 1,`), 1),
			wantErr: ErrUnknownField,
		},
		{
			name:    "unknown bet_params field",
			payload: bytes.Replace(baseCoin, []byte(`"choice": "CARA"`), []byte(`"choice": "CARA", "rigged": true`), 1),
			wantErr: ErrUnknownField,
		},
		{
			name:    "unknown visual op kind",
			payload: bytes.Replace(baseCoin, []byte(`"kind": "motion_start"`), []byte(`"kind": "hacked_op"`), 1),
			wantErr: ErrUnknownOp,
		},
		{
			name:    "duplicate json key",
			payload: bytes.Replace(baseCoin, []byte(`"currency": "FCRED",`), []byte(`"currency": "FCRED", "currency": "FCRED",`), 1),
			wantErr: ErrDuplicateKey,
		},
		{
			name:    "secret key server_seed",
			payload: bytes.Replace(baseCoin, []byte(`"synthetic": true,`), []byte(`"synthetic": true, "server_seed": "abc123",`), 1),
			wantErr: ErrSecretLeak,
		},
		{
			name:    "fiat currency BRL",
			payload: bytes.Replace(baseCoin, []byte(`"currency": "FCRED"`), []byte(`"currency": "BRL"`), 1),
			wantErr: ErrSecretLeak,
		},
		{
			name:    "bare float payout",
			payload: bytes.Replace(baseCoin, []byte(`"payout_minor": 1960,`), []byte(`"payout_minor": 19.60,`), 1),
			wantErr: ErrNumericSafety,
		},
		{
			name:    "unsafe js integer above MAX_SAFE_INTEGER",
			payload: bytes.Replace(baseCoin, []byte(`"payout_minor": 1960,`), []byte(`"payout_minor": 9007199254740992,`), 1),
			wantErr: ErrNumericSafety,
		},
		{
			name:    "stake above coinflip T1 cap",
			payload: bytes.ReplaceAll(baseCoin, []byte(`"stake_minor": 1000,`), []byte(`"stake_minor": 100100,`)),
			wantErr: ErrInvalidStake,
		},
		{
			name:    "stake above slots_3x1 T1 cap",
			payload: bytes.ReplaceAll(baseSlots, []byte(`"stake_minor": 1000,`), []byte(`"stake_minor": 50100,`)),
			wantErr: ErrInvalidStake,
		},
		{
			name:    "non-irreducible rational 200/100",
			payload: bytes.ReplaceAll(baseRoulette, []byte(`"multiplier_rational": "2/1"`), []byte(`"multiplier_rational": "200/100"`)),
			wantErr: ErrSemanticViolation,
		},
		{
			name:    "payout mismatch tampered summary",
			payload: bytes.Replace(baseCoin, []byte(`"payout_minor": 1960,`), []byte(`"payout_minor": 9999,`), 1),
			wantErr: ErrPayoutMismatch,
		},
		{
			name:    "non-contiguous seq",
			payload: bytes.Replace(baseCoin, []byte(`"seq": 3,`), []byte(`"seq": 9,`), 1),
			wantErr: ErrSemanticViolation,
		},
		{
			name:    "aria_live_announcement false violates D9",
			payload: bytes.Replace(baseCoin, []byte(`"aria_live_announcement": true,`), []byte(`"aria_live_announcement": false,`), 1),
			wantErr: ErrSemanticViolation,
		},
		{
			name:    "missing aria_live_announcement rejected",
			payload: bytes.Replace(baseCoin, []byte(`"aria_live_announcement": true,`), []byte(``), 1),
			wantErr: ErrSchemaViolation,
		},
		{
			name:    "pixi_webgl with text_summary fallback rejected",
			payload: bytes.Replace(baseRoulette, []byte(`"fallback_renderer": "svg_dom",`), []byte(`"fallback_renderer": "text_summary",`), 1),
			wantErr: ErrSchemaViolation,
		},
		{
			name:    "slots reel_stops mismatch with defaultSlotStrip",
			payload: bytes.Replace(baseSlots, []byte(`"reel_stops": [0, 1, 2],`), []byte(`"reel_stops": [15, 1, 2],`), 1),
			wantErr: ErrSemanticViolation,
		},
		{
			name:    "roulette invalid pocket color",
			payload: bytes.Replace(baseRoulette, []byte(`"color": "RED"`), []byte(`"color": "BLACK"`), 1),
			wantErr: ErrSemanticViolation,
		},
		{
			name:    "round_complete authoritative_hash divergence",
			payload: bytes.Replace(baseCoin, []byte(`"authoritative_hash": "synth-hash-coinflip-win-001"`), []byte(`"authoritative_hash": "tampered-hash-coinflip-win-001"`), 1),
			wantErr: ErrSemanticViolation,
		},
		{
			name:    "deeply nested json rejected",
			payload: []byte(strings.Repeat(`{"a":`, 20) + `1` + strings.Repeat(`}`, 20)),
			wantErr: ErrSchemaViolation,
		},
		{
			name:    "null literal smuggling in bet_params rejected",
			payload: bytes.Replace(baseCoin, []byte(`"choice": "CARA"`), []byte(`"choice": "CARA", "target": null`), 1),
			wantErr: ErrSchemaViolation,
		},
	}

	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			_, err := ValidateRawEventBookJSON(tc.payload)
			if err == nil {
				t.Fatalf("expected error %v, got nil", tc.wantErr)
			}
			if !errors.Is(err, tc.wantErr) {
				t.Fatalf("expected error wrapping %v, got %v", tc.wantErr, err)
			}
		})
	}
}

func TestProjectRejectsInvalidInputsAndPreservesImmutability(t *testing.T) {
	target := 6
	invalidStake := SyntheticOutcome{
		RoundID:       "r-invalid-stake",
		ModelID:       "slots_3x1",
		Mode:          "STANDARD",
		Label:         "NO_WIN",
		Value:         "LEMON|BAR|BELL",
		Won:           false,
		StakeMinor:    60000, // > slots_3x1 T1 cap 50000
		PayoutMinor:   0,
		MultiplierNum: 0,
		MultiplierDen: 100,
		Symbols:       []string{"LEMON", "BAR", "BELL"},
	}
	if _, err := Project(invalidStake, ProjectOptions{}); !errors.Is(err, ErrInvalidStake) {
		t.Fatalf("expected ErrInvalidStake for slots_3x1 60000, got %v", err)
	}

	tamperedPayout := SyntheticOutcome{
		RoundID:       "r-tampered-payout",
		ModelID:       "dice",
		Mode:          "EXACT",
		Label:         "WIN_EXACT",
		Value:         "6",
		Won:           true,
		StakeMinor:    1000,
		PayoutMinor:   9999,
		MultiplierNum: 576,
		MultiplierDen: 100,
		BetParams:     BetParams{Mode: "EXACT", Target: &target},
	}
	if _, err := Project(tamperedPayout, ProjectOptions{}); !errors.Is(err, ErrPayoutMismatch) {
		t.Fatalf("expected ErrPayoutMismatch, got %v", err)
	}

	replayDisabled := false
	coin := SyntheticOutcome{
		RoundID: "r-replay-opt", ModelID: "coinflip", Mode: "STANDARD",
		Label: "WIN_MATCH", Value: "CARA", Won: true, StakeMinor: 1000, PayoutMinor: 1960,
		MultiplierNum: 196, MultiplierDen: 100, BetParams: BetParams{Mode: "STANDARD", Choice: "CARA"},
	}
	if _, err := Project(coin, ProjectOptions{Mode: PresentationReplay, Replayable: &replayDisabled}); !errors.Is(err, ErrInvalidOption) {
		t.Fatalf("expected ErrInvalidOption when replay disabled in replay mode, got %v", err)
	}
}
