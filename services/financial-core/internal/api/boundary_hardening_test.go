package api_test

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"strings"
	"testing"

	"github.com/core-zero/financial-core/internal/ledger"
)

func sendRawJSON(t *testing.T, method, url, idemKey, apiKey, rawBody string) *http.Response {
	t.Helper()
	req, err := http.NewRequest(method, url, bytes.NewBufferString(rawBody))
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

func TestBoundaryHardening_UnicodeControlAndMetadata(t *testing.T) {
	_, ts := setupHTTPTestServer(t)

	// M8BVAf: \u0000 e bytes NUL nunca podem gerar HTTP 500 ou vazar para o Postgres.
	invalidPayloads := []struct {
		name string
		body string
	}{
		{"nul_escape_metadata", `{"owner_id":"p-nul-1","metadata":{"k":"a\u0000b"}}`},
		{"nul_escape_owner", `{"owner_id":"p-\u0000-1"}`},
		{"raw_nul_byte", "{\"owner_id\":\"p-\x00-raw\"}"},
		{"lone_high_surrogate", `{"owner_id":"p-surr-1","metadata":{"s":"\udaad"}}`},
		{"lone_low_surrogate", `{"owner_id":"p-surr-2","metadata":{"s":"\udfff"}}`},
		{"invalid_utf8_bytes", "{\"owner_id\":\"p-\xff\xfe\"}"},
		{"oversized_owner_id", fmt.Sprintf(`{"owner_id":%q}`, strings.Repeat("a", 129))},
		{"deep_metadata", `{"owner_id":"p-deep","metadata":{"a":{"b":{"c":{"d":{"e":{"f":{"g":1}}}}}}}}`},
	}

	for i, tc := range invalidPayloads {
		t.Run(tc.name, func(t *testing.T) {
			resp := sendRawJSON(t, http.MethodPost, ts.URL+"/v1/wallets", fmt.Sprintf("k-inv-%d", i), "test-admin-key", tc.body)
			defer resp.Body.Close()
			if resp.StatusCode != http.StatusBadRequest {
				t.Fatalf("%s: expected 400 Bad Request, got %d", tc.name, resp.StatusCode)
			}
		})
	}

	t.Run("many_metadata_entries_rejected", func(t *testing.T) {
		entries := make([]string, 0, 65)
		for i := 0; i < 65; i++ {
			entries = append(entries, fmt.Sprintf(`"k%d":"v"`, i))
		}
		raw := fmt.Sprintf(`{"owner_id":"p-many","metadata":{%s}}`, strings.Join(entries, ","))
		resp := sendRawJSON(t, http.MethodPost, ts.URL+"/v1/wallets", "k-inv-many", "test-admin-key", raw)
		defer resp.Body.Close()
		if resp.StatusCode != http.StatusBadRequest {
			t.Fatalf("expected 400 for >64 metadata keys, got %d", resp.StatusCode)
		}
	})

	t.Run("oversized_metadata_rejected", func(t *testing.T) {
		raw := fmt.Sprintf(`{"owner_id":"p-big","metadata":{"blob":%q}}`, strings.Repeat("x", 16*1024+16))
		resp := sendRawJSON(t, http.MethodPost, ts.URL+"/v1/wallets", "k-inv-big", "test-admin-key", raw)
		defer resp.Body.Close()
		if resp.StatusCode != http.StatusBadRequest {
			t.Fatalf("expected 400 for >16KiB metadata, got %d", resp.StatusCode)
		}
	})

	// UTF-8 válido em pt-BR e surrogate pair válido (\uD83D\uDE80) devem ser aceitos.
	t.Run("valid_ptbr_and_emoji_surrogate_pair_accepted", func(t *testing.T) {
		raw := `{"owner_id":"jogador-josé-ção","currency":"CRD","metadata":{"nota":"promoção-\uD83D\uDE80"}}`
		resp := sendRawJSON(t, http.MethodPost, ts.URL+"/v1/wallets", "k-valid-ptbr", "test-admin-key", raw)
		defer resp.Body.Close()
		if resp.StatusCode != http.StatusCreated {
			t.Fatalf("expected 201 Created for valid pt-BR + surrogate pair, got %d", resp.StatusCode)
		}
		var w ledger.WalletDTO
		if err := json.NewDecoder(resp.Body).Decode(&w); err != nil {
			t.Fatal(err)
		}
		if w.OwnerID != "jogador-josé-ção" {
			t.Fatalf("unexpected owner_id %q", w.OwnerID)
		}
	})

	// Header Idempotency-Key com byte de controle ou >256 runes deve falhar com 400.
	t.Run("oversized_idempotency_key_rejected", func(t *testing.T) {
		resp := sendRawJSON(t, http.MethodPost, ts.URL+"/v1/wallets", strings.Repeat("k", 257), "test-admin-key", `{"owner_id":"p-idem"}`)
		defer resp.Body.Close()
		if resp.StatusCode != http.StatusBadRequest {
			t.Fatalf("expected 400 for >256 idempotency key, got %d", resp.StatusCode)
		}
	})

	// ST201: parâmetros query inválidos/repetidos (ex.: ?limit=null&limit=null) retornam 400.
	t.Run("strict_limit_query_validation", func(t *testing.T) {
		for _, path := range []string{
			"/v1/audit-events?limit=null&limit=null",
			"/v1/outbox-events?limit=-1",
			"/v1/reconciliations?limit=9999",
		} {
			resp := doReqWithKey(t, http.MethodGet, ts.URL+path, "", "test-admin-key", nil)
			_ = resp.Body.Close()
			if resp.StatusCode != http.StatusBadRequest {
				t.Fatalf("%s: expected 400 Bad Request, got %d", path, resp.StatusCode)
			}
		}
		okResp := doReqWithKey(t, http.MethodGet, ts.URL+"/v1/audit-events?limit=10", "", "test-admin-key", nil)
		_ = okResp.Body.Close()
		if okResp.StatusCode != http.StatusOK {
			t.Fatalf("expected 200 for valid ?limit=10, got %d", okResp.StatusCode)
		}
	})
}

func TestOpenAPI31_ContractHardening(t *testing.T) {
	specPath := filepath.Join("..", "..", "api", "openapi.yaml")
	raw, err := os.ReadFile(specPath)
	if err != nil {
		t.Fatalf("read %s: %v", specPath, err)
	}
	spec := string(raw)

	if strings.Contains(spec, "nullable: true") {
		t.Fatalf("openapi.yaml must use OAS 3.1 type arrays instead of legacy nullable: true")
	}
	for _, code := range []string{`"400":`, `"401":`, `"403":`, `"404":`, `"422":`} {
		if !strings.Contains(spec, code) {
			t.Fatalf("openapi.yaml missing documented response %s", code)
		}
	}
}
