package api_test

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"strings"
	"testing"
	"time"

	openapi "github.com/core-zero/financial-core/api"
	"github.com/core-zero/financial-core/internal/api"
	"github.com/core-zero/financial-core/internal/cache"
	"github.com/core-zero/financial-core/internal/ledger"
	"github.com/core-zero/financial-core/internal/telemetry"
	"github.com/core-zero/financial-core/internal/testutil"
	"github.com/google/uuid"
	"gopkg.in/yaml.v3"
)

func setupHTTPTestServer(t *testing.T) (*testutil.Env, *httptest.Server) {
	t.Helper()
	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
	t.Cleanup(cancel)

	env, err := testutil.StartEnv(ctx, 32)
	if err != nil {
		t.Fatalf("StartEnv failed: %v", err)
	}
	t.Cleanup(env.Close)

	tel, err := telemetry.New("core-zero-http-test", env.Pool)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = tel.Shutdown(context.Background()) })

	var cc *cache.Client
	if env.RedisAddr != "" {
		cc = cache.New(env.RedisAddr, 5*time.Minute)
		t.Cleanup(func() { _ = cc.Close() })
	}

	svc := ledger.NewService(env.Pool, cc, tel)
	if err := svc.SeedSystemAccounts(ctx); err != nil {
		t.Fatal(err)
	}

	authCfg := api.AuthConfig{
		ClientAPIKey: "test-client-key",
		AdminAPIKey:  "test-admin-key",
	}
	srv := api.NewServer(svc, env.Pool, cc, tel, nil, authCfg)
	ts := httptest.NewServer(srv.Handler())
	t.Cleanup(ts.Close)
	return env, ts
}

func doReqWithKey(t *testing.T, method, url, idemKey, apiKey string, body any) *http.Response {
	t.Helper()
	var reader *bytes.Reader
	if body != nil {
		switch v := body.(type) {
		case string:
			reader = bytes.NewReader([]byte(v))
		default:
			b, err := json.Marshal(v)
			if err != nil {
				t.Fatal(err)
			}
			reader = bytes.NewReader(b)
		}
	} else {
		reader = bytes.NewReader(nil)
	}

	req, err := http.NewRequest(method, url, reader)
	if err != nil {
		t.Fatal(err)
	}
	req.Header.Set("Content-Type", "application/json")
	if idemKey != "" {
		req.Header.Set("Idempotency-Key", idemKey)
	}
	if apiKey != "" {
		req.Header.Set("X-API-Key", apiKey)
	}
	resp, err := http.DefaultClient.Do(req)
	if err != nil {
		t.Fatal(err)
	}
	return resp
}

func doReq(t *testing.T, method, url, idemKey string, body any) *http.Response {
	return doReqWithKey(t, method, url, idemKey, "test-admin-key", body)
}

func TestOpenAPIAndComposeYAMLValid(t *testing.T) {
	var spec map[string]any
	if err := yaml.Unmarshal(openapi.OpenAPISpec, &spec); err != nil {
		t.Fatalf("invalid openapi.yaml: %v", err)
	}
	if spec["openapi"] != "3.1.0" {
		t.Fatalf("expected OpenAPI 3.1.0, got %v", spec["openapi"])
	}

	composePath := filepath.Join("..", "..", "docker-compose.yml")
	rawCompose, err := os.ReadFile(composePath)
	if err != nil {
		t.Fatalf("read docker-compose.yml: %v", err)
	}
	var compose map[string]any
	if err := yaml.Unmarshal(rawCompose, &compose); err != nil {
		t.Fatalf("invalid docker-compose.yml: %v", err)
	}
	services, _ := compose["services"].(map[string]any)
	for _, required := range []string{"postgres", "redis", "core-zero"} {
		if _, ok := services[required]; !ok {
			t.Fatalf("docker-compose.yml missing service %s", required)
		}
	}
}

func TestHTTPEndpointsAndSecurityInvariants(t *testing.T) {
	env, ts := setupHTTPTestServer(t)

	// 1. Health, Ready, OpenAPI
	rHealth := doReq(t, http.MethodGet, ts.URL+"/healthz", "", nil)
	if rHealth.StatusCode != http.StatusOK {
		t.Fatalf("/healthz returned %d", rHealth.StatusCode)
	}
	_ = rHealth.Body.Close()

	rReady := doReq(t, http.MethodGet, ts.URL+"/readyz", "", nil)
	if rReady.StatusCode != http.StatusOK {
		t.Fatalf("/readyz returned %d", rReady.StatusCode)
	}
	_ = rReady.Body.Close()

	rSpec := doReq(t, http.MethodGet, ts.URL+"/openapi.yaml", "", nil)
	if rSpec.StatusCode != http.StatusOK {
		t.Fatalf("/openapi.yaml returned %d", rSpec.StatusCode)
	}
	_ = rSpec.Body.Close()

	// 2. Criar carteiras p1 e p2 + consulta por owner
	rW1 := doReqWithKey(t, http.MethodPost, ts.URL+"/v1/wallets", "http-w1", "test-client-key", map[string]any{"owner_id": "http-p1"})
	if rW1.StatusCode != http.StatusCreated {
		t.Fatalf("create w1 status %d", rW1.StatusCode)
	}
	var w1 ledger.WalletDTO
	_ = json.NewDecoder(rW1.Body).Decode(&w1)
	_ = rW1.Body.Close()

	rByOwner := doReqWithKey(t, http.MethodGet, ts.URL+"/v1/owners/http-p1/wallet", "", "test-client-key", nil)
	if rByOwner.StatusCode != http.StatusOK {
		t.Fatalf("get by owner status %d", rByOwner.StatusCode)
	}
	_ = rByOwner.Body.Close()

	rW2 := doReq(t, http.MethodPost, ts.URL+"/v1/wallets", "http-w2", map[string]any{"owner_id": "http-p2"})
	if rW2.StatusCode != http.StatusCreated {
		t.Fatalf("create w2 status %d", rW2.StatusCode)
	}
	var w2 ledger.WalletDTO
	_ = json.NewDecoder(rW2.Body).Decode(&w2)
	_ = rW2.Body.Close()

	// 3. Rejeição de floats e campos desconhecidos
	rFloat := doReq(t, http.MethodPost, ts.URL+"/v1/grants", "http-float", `{"wallet_id":"`+w1.ID.String()+`","amount":10.5,"reference_id":"f1"}`)
	if rFloat.StatusCode != http.StatusBadRequest {
		t.Fatalf("expected 400 for float amount, got %d", rFloat.StatusCode)
	}
	_ = rFloat.Body.Close()

	rUnknown := doReq(t, http.MethodPost, ts.URL+"/v1/grants", "http-unk", `{"wallet_id":"`+w1.ID.String()+`","amount":100,"reference_id":"u1","available_balance":9999}`)
	if rUnknown.StatusCode != http.StatusBadRequest {
		t.Fatalf("expected 400 for unknown field, got %d", rUnknown.StatusCode)
	}
	_ = rUnknown.Body.Close()

	// 4. Ausência de endpoint administrativo para alterar saldo diretamente
	for _, tc := range []struct{ method, path string }{
		{http.MethodPut, ts.URL + "/v1/wallets/" + w1.ID.String()},
		{http.MethodPatch, ts.URL + "/v1/wallets/" + w1.ID.String() + "/balance"},
		{http.MethodPost, ts.URL + "/v1/admin/wallets/" + w1.ID.String() + "/balance"},
	} {
		resp := doReq(t, tc.method, tc.path, "admin-try", map[string]any{"available_balance": 999999})
		if resp.StatusCode != http.StatusNotFound && resp.StatusCode != http.StatusMethodNotAllowed {
			t.Fatalf("unexpected status %d for direct balance endpoint %s %s", resp.StatusCode, tc.method, tc.path)
		}
		_ = resp.Body.Close()
	}

	// 5. Grant + replay + conflito 409
	rGrant := doReq(t, http.MethodPost, ts.URL+"/v1/grants", "http-grant-1", map[string]any{
		"wallet_id": w1.ID, "amount": 500, "reference_id": "g1",
	})
	if rGrant.StatusCode != http.StatusCreated {
		t.Fatalf("grant status %d", rGrant.StatusCode)
	}
	_ = rGrant.Body.Close()

	rReplay := doReq(t, http.MethodPost, ts.URL+"/v1/grants", "http-grant-1", map[string]any{
		"wallet_id": w1.ID, "amount": 500, "reference_id": "g1",
	})
	if rReplay.StatusCode != http.StatusCreated || rReplay.Header.Get("Idempotent-Replay") != "true" {
		t.Fatalf("expected Idempotent-Replay=true on replay, got status=%d header=%q", rReplay.StatusCode, rReplay.Header.Get("Idempotent-Replay"))
	}
	_ = rReplay.Body.Close()

	rConflict := doReq(t, http.MethodPost, ts.URL+"/v1/grants", "http-grant-1", map[string]any{
		"wallet_id": w1.ID, "amount": 501, "reference_id": "g1",
	})
	if rConflict.StatusCode != http.StatusConflict {
		t.Fatalf("expected 409 Conflict on idempotency payload mismatch, got %d", rConflict.StatusCode)
	}
	_ = rConflict.Body.Close()

	// 6. Transferência + consulta de histórico paginado + reconciliação + métricas
	rTr := doReq(t, http.MethodPost, ts.URL+"/v1/transfers", "http-tr-1", map[string]any{
		"from_wallet_id": w1.ID, "to_wallet_id": w2.ID, "amount": 200, "reference_id": "tr1",
	})
	if rTr.StatusCode != http.StatusCreated {
		t.Fatalf("transfer status %d", rTr.StatusCode)
	}
	_ = rTr.Body.Close()

	rEntries := doReq(t, http.MethodGet, ts.URL+"/v1/wallets/"+w1.ID.String()+"/entries?limit=1", "", nil)
	if rEntries.StatusCode != http.StatusOK {
		t.Fatalf("entries status %d", rEntries.StatusCode)
	}
	var page ledger.EntryHistoryPage
	_ = json.NewDecoder(rEntries.Body).Decode(&page)
	_ = rEntries.Body.Close()
	if len(page.Items) != 1 || !page.HasMore {
		t.Fatalf("expected paginated history page, got %+v", page)
	}

	rRecon := doReq(t, http.MethodPost, ts.URL+"/v1/reconciliations", "", nil)
	if rRecon.StatusCode != http.StatusCreated {
		t.Fatalf("reconciliations status %d", rRecon.StatusCode)
	}
	var rep ledger.ReconciliationReport
	_ = json.NewDecoder(rRecon.Body).Decode(&rep)
	_ = rRecon.Body.Close()
	if rep.Status != "PASSED" || rep.DiscrepancyCount != 0 {
		t.Fatalf("expected PASSED reconciliation, got %+v", rep)
	}

	rMetrics := doReq(t, http.MethodGet, ts.URL+"/metrics", "", nil)
	if rMetrics.StatusCode != http.StatusOK {
		t.Fatalf("/metrics status %d", rMetrics.StatusCode)
	}
	buf := new(bytes.Buffer)
	_, _ = buf.ReadFrom(rMetrics.Body)
	_ = rMetrics.Body.Close()
	if !strings.Contains(buf.String(), "corezero_operation_duration_ms") {
		t.Fatalf("/metrics missing OTel histogram corezero_operation_duration_ms")
	}

	// 7. Derruba Redis e valida que /readyz continua 200 com redis=degraded
	if err := env.StopRedis(); err != nil {
		t.Fatal(err)
	}
	rReadyDeg := doReq(t, http.MethodGet, ts.URL+"/readyz", "", nil)
	if rReadyDeg.StatusCode != http.StatusOK {
		t.Fatalf("expected /readyz 200 when Redis down, got %d", rReadyDeg.StatusCode)
	}
	var readyBody map[string]string
	_ = json.NewDecoder(rReadyDeg.Body).Decode(&readyBody)
	_ = rReadyDeg.Body.Close()
	if env.RedisAddr != "" && readyBody["redis"] != "degraded" {
		t.Fatalf("expected redis=degraded in /readyz, got %+v", readyBody)
	}
}

func FuzzHTTPTransferPayload(f *testing.F) {
	f.Add(`{"from_wallet_id":"` + uuid.NewString() + `","to_wallet_id":"` + uuid.NewString() + `","amount":10,"reference_id":"r1"}`)
	f.Add(`{"from_wallet_id":"bad","amount":10.5}`)
	f.Add(`{"unknown":true}`)
	f.Add(`not-json`)

	// Fuzzing stateless sobre validação/decodificação HTTP sem precisar reiniciar Postgres por iteração.
	f.Fuzz(func(t *testing.T, payload string) {
		srv := api.NewServer(ledger.NewService(nil, nil, nil), nil, nil, nil, nil, api.AuthConfig{
			ClientAPIKey: "fuzz-client",
			AdminAPIKey:  "fuzz-admin",
		})
		req := httptest.NewRequest(http.MethodPost, "/v1/transfers", strings.NewReader(payload))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("X-API-Key", "fuzz-client")
		rec := httptest.NewRecorder()

		// Não deve haver panic mesmo diante de payloads arbitrários.
		func() {
			defer func() {
				if r := recover(); r != nil {
					t.Fatalf("panic handling payload %q: %v", payload, r)
				}
			}()
			srv.Handler().ServeHTTP(rec, req)
			if rec.Code == http.StatusOK || rec.Code == http.StatusCreated {
				t.Fatalf("unexpected success on unkeyed payload %q: %d", payload, rec.Code)
			}
		}()
	})
}
