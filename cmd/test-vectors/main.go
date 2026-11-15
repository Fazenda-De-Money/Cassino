// Command test-vectors exporta vetores reproduzíveis usando detrng (isolado fora do runtime normal)
// para validar paridade exata entre Go e o simulador Python.
package main

import (
	"bytes"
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

type invalidParamCase struct {
	ModelID   string         `json:"model_id"`
	BetParams map[string]any `json:"bet_params"`
	Reason    string         `json:"reason"`
}

type bundleDocument struct {
	ModelsMetadata    []model.Metadata   `json:"models_metadata"`
	Vectors           []testVector       `json:"vectors"`
	InvalidParamCases []invalidParamCase `json:"invalid_param_cases"`
}

func main() {
	outPath := flag.String("out", "reports/stats/go_test_vectors.json", "caminho de saída")
	format := flag.String("format", "array", "formato: array ou bundle")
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
		{"dice", 5, 500, map[string]any{"mode": "LOW"}},
		{"dice", 6, 500, map[string]any{"mode": "OVER_4"}},
		{"roulette_eu", 7, 500, map[string]any{"mode": "STRAIGHT", "number": 17}},
		{"roulette_eu", 8, 500, map[string]any{"mode": "RED"}},
		{"roulette_eu", 9, 500, map[string]any{"mode": "BLACK"}},
		{"roulette_eu", 10, 500, map[string]any{"mode": "EVEN"}},
		{"roulette_eu", 11, 500, map[string]any{"mode": "ODD"}},
		{"roulette_eu", 12, 500, map[string]any{"mode": "DOZEN_1"}},
		{"roulette_eu", 13, 500, map[string]any{"mode": "DOZEN_2"}},
		{"roulette_eu", 14, 500, map[string]any{"mode": "DOZEN_3"}},
		{"slots_3x1", 15, 1000, map[string]any{}},
		{"slots_3x1", 16, 1000, map[string]any{}},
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

	invalidCases := []invalidParamCase{
		{ModelID: "coinflip", BetParams: map[string]any{"choice": "SIDE"}, Reason: "invalid choice"},
		{ModelID: "coinflip", BetParams: map[string]any{"choice": "CARA", "extra": 1}, Reason: "forbidden parameter"},
		{ModelID: "dice", BetParams: map[string]any{"mode": "EXACT", "target": 7}, Reason: "target out of [1,6]"},
		{ModelID: "dice", BetParams: map[string]any{"mode": "HIGH", "target": 5}, Reason: "target forbidden for HIGH"},
		{ModelID: "roulette_eu", BetParams: map[string]any{"mode": "STRAIGHT", "number": 37}, Reason: "number out of [0,36]"},
		{ModelID: "roulette_eu", BetParams: map[string]any{"mode": "RED", "number": 1}, Reason: "number forbidden for RED"},
		{ModelID: "slots_3x1", BetParams: map[string]any{"mode": "TURBO"}, Reason: "unsupported slots mode"},
	}

	var payload any = vectors
	if *format == "bundle" {
		payload = bundleDocument{
			ModelsMetadata:    reg.List(),
			Vectors:           vectors,
			InvalidParamCases: invalidCases,
		}
	}

	if err := os.MkdirAll(filepath.Dir(*outPath), 0o750); err != nil {
		panic(err)
	}
	var raw []byte
	var err error
	if *format == "bundle" {
		// Compacta por linha mantendo revisão e tamanho enxuto no git.
		var buf bytes.Buffer
		enc := json.NewEncoder(&buf)
		enc.SetEscapeHTML(false)
		err = enc.Encode(payload)
		raw = buf.Bytes()
	} else {
		raw, err = json.MarshalIndent(payload, "", "  ")
	}
	if err != nil {
		panic(err)
	}
	if err := os.WriteFile(*outPath, raw, 0o600); err != nil {
		panic(err)
	}
	fmt.Printf("Exportados %d vetores determinísticos (%s) para %s\n", len(vectors), *format, *outPath)
}
