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
}
