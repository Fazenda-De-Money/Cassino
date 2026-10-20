// Command test-vectors exporta vetores reproduzíveis usando detrng (isolado fora do runtime normal)
// para validar paridade exata entre Go e o simulador Python.
package main

import (
	"encoding/json"
	"flag"
	"fmt"
	"os"
	"path/filepath"

	"core-zero/internal/model"
	"core-zero/internal/rng/detrng"
)

const vectorServerSeed = "000102030405060708090a0b0c0d0e0f101112131415161718191a1b1c1d1e1f"

type testVector struct {
	ModelID       string         `json:"model_id"`
	ModelVersion  string         `json:"model_version"`
	SpecDigest    string         `json:"spec_digest"`
	ServerSeedHex string         `json:"server_seed_hex"`
	ClientSeed    string         `json:"client_seed"`
	Nonce         uint64         `json:"nonce"`
	Stake         int64          `json:"stake"`
	BetParams     map[string]any `json:"bet_params"`
	Outcome       model.Outcome  `json:"outcome"`
	Payout        int64          `json:"payout"`
}

func main() {
	outPath := flag.String("out", "reports/stats/go_test_vectors.json", "caminho de saída")
	flag.Parse()

	reg := model.NewDefaultRegistry()
	cases := []struct {
		modelID string
		nonce   uint64
		stake   int64
		params  map[string]any
	}{
		{"coinflip", 1, 500, map[string]any{"choice": "CARA"}},
		{"coinflip", 2, 500, map[string]any{"choice": "COROA"}},
		{"dice", 3, 500, map[string]any{"mode": "EXACT", "target": 6}},
		{"dice", 4, 500, map[string]any{"mode": "HIGH"}},
		{"roulette_eu", 5, 500, map[string]any{"mode": "STRAIGHT", "number": 17}},
		{"roulette_eu", 6, 500, map[string]any{"mode": "RED"}},
		{"slots_3x1", 7, 1000, map[string]any{}},
		{"slots_3x1", 8, 1000, map[string]any{}},
	}

	vectors := make([]testVector, 0, len(cases))
	for _, c := range cases {
		m, err := reg.Get(c.modelID, "v1.0.0")
		if err != nil {
			panic(err)
		}
		validated, err := m.ValidateParams(c.params)
		if err != nil {
			panic(err)
		}
		stream, err := detrng.NewDeterministicStream(vectorServerSeed, "core-zero-vector", c.nonce)
		if err != nil {
			panic(err)
		}
		out, err := m.Evaluate(stream, validated)
		if err != nil {
			panic(err)
		}
		payout, err := model.ComputePayout(c.stake, out.MultiplierNum, out.MultiplierDen)
		if err != nil {
			panic(err)
		}
		vectors = append(vectors, testVector{
			ModelID:       c.modelID,
			ModelVersion:  "v1.0.0",
			SpecDigest:    m.Metadata().SpecDigest,
			ServerSeedHex: vectorServerSeed,
			ClientSeed:    "core-zero-vector",
			Nonce:         c.nonce,
			Stake:         c.stake,
			BetParams:     c.params,
			Outcome:       out,
			Payout:        payout,
		})
	}

	if err := os.MkdirAll(filepath.Dir(*outPath), 0o755); err != nil {
		panic(err)
	}
	raw, err := json.MarshalIndent(vectors, "", "  ")
	if err != nil {
		panic(err)
	}
	if err := os.WriteFile(*outPath, raw, 0o644); err != nil {
		panic(err)
	}
	fmt.Printf("Exportados %d vetores determinísticos para %s\n", len(vectors), *outPath)
}
