package engine_test

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"testing"

	"core-zero/internal/engine"
	"core-zero/internal/model"
	"core-zero/internal/rng"
)

func refParamsDigest(sessionID, playerID, modelID, modelVersion, seedID string, stake int64, betParams map[string]any) string {
	payload := struct {
		SessionID    string         `json:"session_id"`
		PlayerID     string         `json:"player_id"`
		ModelID      string         `json:"model_id"`
		ModelVersion string         `json:"model_version"`
		SeedID       string         `json:"seed_id"`
		Stake        int64          `json:"stake"`
		BetParams    map[string]any `json:"bet_params"`
	}{sessionID, playerID, modelID, modelVersion, seedID, stake, engine.NormalizeBetParams(betParams)}
	raw, _ := json.Marshal(payload)
	sum := sha256.Sum256(raw)
	return hex.EncodeToString(sum[:])
}

func refOutcomeIntegrityHash(r *engine.RoundRecord) string {
	payload := struct {
		RoundID         string         `json:"round_id"`
		ModelID         string         `json:"model_id"`
		ModelVersion    string         `json:"model_version"`
		ModelSpecDigest string         `json:"model_spec_digest"`
		Stake           int64          `json:"stake"`
		SeedID          string         `json:"seed_id"`
		ServerSeedHash  string         `json:"server_seed_hash"`
		ClientSeed      string         `json:"client_seed"`
		Nonce           uint64         `json:"nonce"`
		Outcome         *model.Outcome `json:"outcome"`
		Payout          int64          `json:"payout"`
	}{
		RoundID:         r.RoundID,
		ModelID:         r.ModelID,
		ModelVersion:    r.ModelVersion,
		ModelSpecDigest: r.ModelSpecDigest,
		Stake:           r.Stake,
		SeedID:          r.SeedID,
		ServerSeedHash:  r.ServerSeedHash,
		ClientSeed:      r.ClientSeed,
		Nonce:           r.Nonce,
		Outcome:         r.Outcome,
		Payout:          r.Payout,
	}
	raw, _ := json.Marshal(payload)
	sum := sha256.Sum256(raw)
	return hex.EncodeToString(sum[:])
}

func TestDigestParityBitForBitWithJSONMarshal(t *testing.T) {
	paramCases := []map[string]any{
		nil,
		{},
		{"choice": "CARA"},
		{"mode": "EXACT", "target": 6},
		{"mode": "STRAIGHT", "number": 17, "note": `a"b\c<d>&e`},
		{"utf8": "jogadôr-ção"},
	}
	for _, bp := range paramCases {
		got := engine.ComputeParamsDigest("sess-1", "p-1", "dice", "v1.0.0", "seed-1", 500, bp)
		want := refParamsDigest("sess-1", "p-1", "dice", "v1.0.0", "seed-1", 500, bp)
		if got != want {
			t.Fatalf("ComputeParamsDigest divergiu para %+v: got %s want %s", bp, got, want)
		}
	}

	outcomeCases := []*model.Outcome{
		nil,
		{
			ModelID:       "coinflip",
			ModelVersion:  "v1.0.0",
			SpecDigest:    "abc",
			Mode:          "STANDARD",
			Label:         "WIN_MATCH",
			Value:         "CARA",
			Won:           true,
			MultiplierNum: 196,
			MultiplierDen: 100,
			Draws:         []rng.DrawRecord{{Index: 0, Bound: 2, Value: 0, Cursor: 0, ChunkIndex: 0, Rejections: 0}},
		},
		{
			ModelID:       "slots_3x1",
			ModelVersion:  "v1.0.0",
			SpecDigest:    "def",
			Mode:          "STANDARD",
			Label:         "TRIPLE_CHERRY",
			Value:         "CHERRY|CHERRY|CHERRY",
			Symbols:       []string{"CHERRY", "CHERRY", "CHERRY"},
			Won:           true,
			MultiplierNum: 400,
			MultiplierDen: 100,
			Draws: []rng.DrawRecord{
				{Index: 0, Bound: 32, Value: 0, Cursor: 0, ChunkIndex: 0, Rejections: 0},
				{Index: 1, Bound: 32, Value: 0, Cursor: 0, ChunkIndex: 1, Rejections: 0},
				{Index: 2, Bound: 32, Value: 0, Cursor: 0, ChunkIndex: 2, Rejections: 0},
			},
		},
	}

	for _, out := range outcomeCases {
		rec := &engine.RoundRecord{
			RoundID:         "r-parity",
			ModelID:         "slots_3x1",
			ModelVersion:    "v1.0.0",
			ModelSpecDigest: "spec<1>&2",
			Stake:           500,
			SeedID:          "seed-1",
			ServerSeedHash:  "hash-1",
			ClientSeed:      "cs",
			Nonce:           42,
			Outcome:         out,
			Payout:          2000,
		}
		got := engine.ComputeOutcomeIntegrityHash(rec)
		want := refOutcomeIntegrityHash(rec)
		if got != want {
			t.Fatalf("ComputeOutcomeIntegrityHash divergiu: got %s want %s", got, want)
		}
	}
}
