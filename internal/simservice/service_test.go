package simservice_test

import (
	"bytes"
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"core-zero/internal/model"
	"core-zero/internal/rng"
	"core-zero/internal/simservice"
	"core-zero/internal/verifier"
)

func TestValidateLoopbackAddr_RejectsWildcardAndExternalHosts(t *testing.T) {
	if err := simservice.ValidateLoopbackAddr("127.0.0.1:8181"); err != nil {
		t.Fatalf("loopback válido rejeitado: %v", err)
	}
	if err := simservice.ValidateLoopbackAddr("localhost:8181"); err != nil {
		t.Fatalf("localhost rejeitado: %v", err)
	}
	for _, bad := range []string{"0.0.0.0:8181", "192.168.1.10:8181", ":8181", "invalido"} {
		if err := simservice.ValidateLoopbackAddr(bad); err == nil {
			t.Fatalf("endereço %q deveria ser rejeitado", bad)
		}
	}
}

func TestSimulationReportService_EndpointsExportVerifyAndIsolation(t *testing.T) {
	tmp := t.TempDir()
	expDir := filepath.Join(tmp, "experiments")
	if err := os.MkdirAll(expDir, 0o750); err != nil {
		t.Fatal(err)
	}
	sampleReport := `{"run_metadata":{"experiment_id":"exp-test","generated_at_utc":"2026-12-03T00:00:00Z","total_samples_processed":100000},"results":[{"model_id":"coinflip","rounds":100000,"observed_rtp":0.98}]}`
	if err := os.WriteFile(filepath.Join(expDir, "exp-test.json"), []byte(sampleReport), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(expDir, "exp-test.csv"), []byte("model_id,rounds\ncoinflip,100000\n"), 0o600); err != nil {
		t.Fatal(err)
	}
	if err := os.WriteFile(filepath.Join(expDir, "exp-test.jsonl"), []byte(`{"experiment_id":"exp-test","model_id":"coinflip"}`+"\n"), 0o600); err != nil {
		t.Fatal(err)
	}

	reg := model.NewDefaultRegistry()
	svc, err := simservice.NewService(simservice.Config{
		Registry:   reg,
		ReportsDir: tmp,
	})
	if err != nil {
		t.Fatal(err)
	}
	h := svc.Handler()

	// 1. Health, readyz, OpenAPI e CORS loopback do Terminal 3
	req := httptest.NewRequest(http.MethodGet, "/healthz", nil)
	req.Header.Set("Origin", "http://127.0.0.1:3002")
	rr := httptest.NewRecorder()
	h.ServeHTTP(rr, req)
	if rr.Code != http.StatusOK || rr.Header().Get("Access-Control-Allow-Origin") != "http://127.0.0.1:3002" {
		t.Fatalf("healthz/CORS inesperado: code=%d cors=%q", rr.Code, rr.Header().Get("Access-Control-Allow-Origin"))
	}
	if rr.Header().Get("X-Content-Type-Options") != "nosniff" || rr.Header().Get("X-Frame-Options") != "DENY" {
		t.Fatal("headers de segurança ausentes")
	}

	for _, ep := range []string{"/readyz", "/v1/models", "/v1/models/slots_3x1", "/v1/models/slots_3x1/distribution"} {
		r2 := httptest.NewRecorder()
		h.ServeHTTP(r2, httptest.NewRequest(http.MethodGet, ep, nil))
		if r2.Code != http.StatusOK {
			t.Fatalf("GET %s retornou %d: %s", ep, r2.Code, r2.Body.String())
		}
		body := r2.Body.String()
		for _, forbidden := range []string{"server_seed", ".wal", "token_hash"} {
			if strings.Contains(body, forbidden) {
				t.Fatalf("GET %s vazou termo proibido %q", ep, forbidden)
			}
		}
	}
	rSpec := httptest.NewRecorder()
	h.ServeHTTP(rSpec, httptest.NewRequest(http.MethodGet, "/openapi.yaml", nil))
	if rSpec.Code != http.StatusOK || !strings.Contains(rSpec.Body.String(), "openapi: 3.0.3") {
		t.Fatalf("GET /openapi.yaml inesperado: %d", rSpec.Code)
	}

	// 2. Histórico e exportação JSON / CSV / JSONL + bloqueio de traversal
	rrList := httptest.NewRecorder()
	h.ServeHTTP(rrList, httptest.NewRequest(http.MethodGet, "/v1/simulations", nil))
	if rrList.Code != http.StatusOK || !strings.Contains(rrList.Body.String(), "exp-test") {
		t.Fatalf("GET /v1/simulations inesperado: %d %s", rrList.Code, rrList.Body.String())
	}

	for _, tc := range []struct {
		url      string
		wantType string
	}{
		{"/v1/simulations/exp-test", "application/json"},
		{"/v1/simulations/exp-test/export?format=csv", "text/csv"},
		{"/v1/simulations/exp-test/export?format=jsonl", "application/x-ndjson"},
	} {
		re := httptest.NewRecorder()
		h.ServeHTTP(re, httptest.NewRequest(http.MethodGet, tc.url, nil))
		if re.Code != http.StatusOK || !strings.Contains(re.Header().Get("Content-Type"), tc.wantType) {
			t.Fatalf("GET %s falhou: code=%d ct=%q", tc.url, re.Code, re.Header().Get("Content-Type"))
		}
	}

	rrBadID := httptest.NewRecorder()
	h.ServeHTTP(rrBadID, httptest.NewRequest(http.MethodGet, "/v1/simulations/..%2F..%2Fetc%2Fpasswd", nil))
	if rrBadID.Code != http.StatusNotFound {
		t.Fatalf("traversal deveria retornar 404, obtido %d", rrBadID.Code)
	}

	// 3. POST /v1/verify com vetor válido pós-rotação
	seedBytes := make([]byte, 32)
	for i := range seedBytes {
		seedBytes[i] = byte(i + 3)
	}
	seedHex := hex.EncodeToString(seedBytes)
	sum := sha256.Sum256(seedBytes)
	seedHash := hex.EncodeToString(sum[:])

	m, _ := reg.Get("coinflip", "v1.0.0")
	_, _, specDigest := m.Identity()
	vp, _ := m.ValidateParams(map[string]any{"choice": "CARA"})
	stream, _ := rng.NewHMACStream(seedBytes, "verify-client", 1)
	out, _ := m.Evaluate(stream, vp)
	payout, _ := model.ComputePayout(500, out.MultiplierNum, out.MultiplierDen)

	reqBody, _ := json.Marshal(map[string]any{
		"server_seed_hex":           seedHex,
		"expected_server_seed_hash": seedHash,
		"client_seed":               "verify-client",
		"nonce":                     1,
		"model_id":                  "coinflip",
		"model_version":             "v1.0.0",
		"expected_spec_digest":      specDigest,
		"stake":                     500,
		"bet_params":                map[string]any{"choice": "CARA"},
		"expected_outcome":          out,
		"expected_payout":           payout,
	})
	rrVer := httptest.NewRecorder()
	h.ServeHTTP(rrVer, httptest.NewRequest(http.MethodPost, "/v1/verify", bytes.NewReader(reqBody)))
	if rrVer.Code != http.StatusOK {
		t.Fatalf("POST /v1/verify retornou %d: %s", rrVer.Code, rrVer.Body.String())
	}
	var vrep verifier.Report
	if err := json.Unmarshal(rrVer.Body.Bytes(), &vrep); err != nil || !vrep.Valid {
		t.Fatalf("POST /v1/verify inválido: %+v (%v)", vrep, err)
	}
	if rrVer.Header().Get("X-Core-Zero-Data-Source") != simservice.DataSourceLiveReadOnly ||
		rrVer.Header().Get("X-Core-Zero-Hash-Disclaimer") == "" {
		t.Fatalf("headers de proveniência ausentes em /v1/verify")
	}

	// 4. Distribuições com possible_outcomes + cumulative_prob em [0,1] nos 4 modelos e CORS player.localhost:3302
	for _, mid := range []string{"coinflip", "dice", "roulette_eu", "slots_3x1"} {
		reqDist := httptest.NewRequest(http.MethodGet, "/v1/models/"+mid+"/distribution", nil)
		reqDist.Header.Set("Origin", "http://player.localhost:3302")
		rrDist := httptest.NewRecorder()
		h.ServeHTTP(rrDist, reqDist)
		if rrDist.Code != http.StatusOK || rrDist.Header().Get("Access-Control-Allow-Origin") != "http://player.localhost:3302" {
			t.Fatalf("distribution %s falhou: code=%d cors=%q", mid, rrDist.Code, rrDist.Header().Get("Access-Control-Allow-Origin"))
		}
		var dist struct {
			DataSource       string `json:"data_source"`
			PossibleOutcomes []any  `json:"possible_outcomes"`
			PaytableCDF      []struct {
				CumulativeProb float64 `json:"cumulative_prob"`
			} `json:"paytable_cdf"`
		}
		if err := json.Unmarshal(rrDist.Body.Bytes(), &dist); err != nil {
			t.Fatalf("decode distribution %s: %v", mid, err)
		}
		if dist.DataSource != simservice.DataSourceLiveReadOnly || len(dist.PossibleOutcomes) == 0 || len(dist.PaytableCDF) == 0 {
			t.Fatalf("distribution %s incompleta: %+v", mid, dist)
		}
		for _, pt := range dist.PaytableCDF {
			if pt.CumulativeProb < 0 || pt.CumulativeProb > 1.0 {
				t.Fatalf("cumulative_prob fora de [0,1] em %s: %f", mid, pt.CumulativeProb)
			}
		}
	}

	// 5. Fixtures read-only (SYNTHETIC_FIXTURE) + UNAVAILABLE quando não há experimentos
	emptySvc, err := simservice.NewService(simservice.Config{
		Registry:    reg,
		ReportsDir:  t.TempDir(),
		FixturesDir: filepath.Join("..", "..", "contracts"),
	})
	if err != nil {
		t.Fatal(err)
	}
	eh := emptySvc.Handler()
	rrEmptySim := httptest.NewRecorder()
	eh.ServeHTTP(rrEmptySim, httptest.NewRequest(http.MethodGet, "/v1/simulations", nil))
	if rrEmptySim.Code != http.StatusOK || rrEmptySim.Header().Get("X-Core-Zero-Data-Source") != simservice.DataSourceUnavailable {
		t.Fatalf("empty simulations deve sinalizar UNAVAILABLE, got code=%d hdr=%q", rrEmptySim.Code, rrEmptySim.Header().Get("X-Core-Zero-Data-Source"))
	}

	rrFixList := httptest.NewRecorder()
	eh.ServeHTTP(rrFixList, httptest.NewRequest(http.MethodGet, "/v1/fixtures", nil))
	if rrFixList.Code != http.StatusOK || rrFixList.Header().Get("X-Core-Zero-Data-Source") != simservice.DataSourceSyntheticFixture {
		t.Fatalf("GET /v1/fixtures falhou: code=%d hdr=%q", rrFixList.Code, rrFixList.Header().Get("X-Core-Zero-Data-Source"))
	}
	if !strings.Contains(rrFixList.Body.String(), `"coinflip-win"`) {
		t.Fatalf("fixture coinflip-win ausente: %s", rrFixList.Body.String())
	}

	rrFixGet := httptest.NewRecorder()
	eh.ServeHTTP(rrFixGet, httptest.NewRequest(http.MethodGet, "/v1/fixtures/coinflip-win", nil))
	if rrFixGet.Code != http.StatusOK || !strings.Contains(rrFixGet.Body.String(), simservice.DataSourceSyntheticFixture) {
		t.Fatalf("GET /v1/fixtures/coinflip-win falhou: %d", rrFixGet.Code)
	}
	rrBadFix := httptest.NewRecorder()
	eh.ServeHTTP(rrBadFix, httptest.NewRequest(http.MethodGet, "/v1/fixtures/bad.id", nil))
	if rrBadFix.Code != http.StatusBadRequest {
		t.Fatalf("GET /v1/fixtures/bad.id want 400, got %d", rrBadFix.Code)
	}
}

func TestCanonicalBindAddrAndAllowedOrigins(t *testing.T) {
	for _, ok := range []string{"127.0.0.1:8181", ":8181", "172.22.0.5:8181"} {
		got, err := simservice.CanonicalBindAddr(ok, true)
		if err != nil || got == "" {
			t.Fatalf("CanonicalBindAddr(%q, true) falhou: got=%q err=%v", ok, got, err)
		}
	}
	for _, bad := range []string{"8.8.8.8:8181", "0.0.0.0:8181", ":0"} {
		if _, err := simservice.CanonicalBindAddr(bad, true); err == nil {
			t.Fatalf("CanonicalBindAddr(%q, true) deveria falhar", bad)
		}
	}
	if _, err := simservice.NewService(simservice.Config{
		Registry:       model.NewDefaultRegistry(),
		AllowedOrigins: []string{"*"},
	}); err == nil {
		t.Fatal("origem wildcard '*' deveria ser rejeitada")
	}
	svc, err := simservice.NewService(simservice.Config{
		Registry:       model.NewDefaultRegistry(),
		ReportsDir:     t.TempDir(),
		AllowedOrigins: []string{"http://player:3002"},
	})
	if err != nil {
		t.Fatalf("NewService com origem interna falhou: %v", err)
	}
	req := httptest.NewRequest(http.MethodGet, "/healthz", nil)
	req.Header.Set("Origin", "http://player:3002")
	rr := httptest.NewRecorder()
	svc.Handler().ServeHTTP(rr, req)
	if rr.Header().Get("Access-Control-Allow-Origin") != "http://player:3002" {
		t.Fatalf("origem configurada nao permitida: %q", rr.Header().Get("Access-Control-Allow-Origin"))
	}
}
