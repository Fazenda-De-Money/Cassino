package api_test

import (
	"encoding/json"
	"net/http"
	"strings"
	"testing"

	"github.com/core-zero/financial-core/internal/ledger"
)

func TestAuditRegressions_HTTP(t *testing.T) {
	_, ts := setupHTTPTestServer(t)

	// AUDIT-004: Rotas financeiras e administrativas exigem API Key e separam privilégios client vs admin.
	t.Run("AUDIT-004_authz_enforcement", func(t *testing.T) {
		// Sem chave -> 401
		rNoAuth := doReqWithKey(t, http.MethodPost, ts.URL+"/v1/wallets", "k-noauth", "", map[string]any{"owner_id": "unauth"})
		if rNoAuth.StatusCode != http.StatusUnauthorized {
			t.Fatalf("expected 401 without API key, got %d", rNoAuth.StatusCode)
		}
		_ = rNoAuth.Body.Close()

		// Client key válida cria carteira -> 201
		rClientWallet := doReqWithKey(t, http.MethodPost, ts.URL+"/v1/wallets", "k-cw-auth", "test-client-key", map[string]any{"owner_id": "auth-p1"})
		if rClientWallet.StatusCode != http.StatusCreated {
			t.Fatalf("expected 201 for client wallet creation, got %d", rClientWallet.StatusCode)
		}
		var w1 ledger.WalletDTO
		_ = json.NewDecoder(rClientWallet.Body).Decode(&w1)
		_ = rClientWallet.Body.Close()

		// Client key tentando rotas admin -> 403 Forbidden
		adminRoutes := []struct {
			method string
			path   string
			body   any
		}{
			{http.MethodPost, "/v1/grants", map[string]any{"wallet_id": w1.ID, "amount": 100, "reference_id": "g1"}},
			{http.MethodPost, "/v1/reconciliations", nil},
			{http.MethodGet, "/v1/reconciliations", nil},
			{http.MethodGet, "/v1/audit-events", nil},
			{http.MethodGet, "/v1/outbox-events", nil},
			{http.MethodGet, "/metrics", nil},
			{http.MethodPost, "/v1/reservations/expire", nil},
		}
		for _, tc := range adminRoutes {
			resp := doReqWithKey(t, tc.method, ts.URL+tc.path, "k-forb-"+tc.path, "test-client-key", tc.body)
			if resp.StatusCode != http.StatusForbidden {
				t.Fatalf("expected 403 for client key on %s %s, got %d", tc.method, tc.path, resp.StatusCode)
			}
			_ = resp.Body.Close()
		}

		// Admin key via Authorization: Bearer -> 201 em /v1/grants
		req, _ := http.NewRequest(http.MethodPost, ts.URL+"/v1/grants", strings.NewReader(`{"wallet_id":"`+w1.ID.String()+`","amount":100,"reference_id":"adm-g1"}`))
		req.Header.Set("Content-Type", "application/json")
		req.Header.Set("Idempotency-Key", "k-adm-grant")
		req.Header.Set("Authorization", "Bearer test-admin-key")
		req.Header.Set("X-Actor-ID", "ops user<script>")
		resp, err := http.DefaultClient.Do(req)
		if err != nil {
			t.Fatal(err)
		}
		if resp.StatusCode != http.StatusCreated {
			t.Fatalf("expected 201 for admin bearer grant, got %d", resp.StatusCode)
		}
		_ = resp.Body.Close()

		// Confirma que Actor.Type foi gravado como "admin" e Actor.ID sanitizado no audit_events
		rAudit := doReqWithKey(t, http.MethodGet, ts.URL+"/v1/audit-events?limit=5", "", "test-admin-key", nil)
		if rAudit.StatusCode != http.StatusOK {
			t.Fatalf("expected 200 on audit-events, got %d", rAudit.StatusCode)
		}
		var auditResp struct {
			Items []ledger.AuditEventDTO `json:"items"`
		}
		_ = json.NewDecoder(rAudit.Body).Decode(&auditResp)
		_ = rAudit.Body.Close()
		found := false
		for _, ev := range auditResp.Items {
			if ev.IdempotencyKey == "k-adm-grant" {
				found = true
				if ev.ActorType != "admin" || strings.ContainsAny(ev.ActorID, " <>") {
					t.Fatalf("unsanitized or spoofed actor: type=%q id=%q", ev.ActorType, ev.ActorID)
				}
			}
		}
		if !found {
			t.Fatalf("expected audit event for k-adm-grant")
		}
	})

	// AUDIT-009 e AUDIT-010: Rota sem conflito, headers de segurança e erro JSON sanitizado.
	t.Run("AUDIT-009_010_headers_sanitized_errors_and_routes", func(t *testing.T) {
		resp := doReqWithKey(t, http.MethodPost, ts.URL+"/v1/transfers", "k-bad-json", "test-client-key", `{"unknown_field":1}`)
		defer func() { _ = resp.Body.Close() }()

		if resp.StatusCode != http.StatusBadRequest {
			t.Fatalf("expected 400, got %d", resp.StatusCode)
		}
		if resp.Header.Get("X-Content-Type-Options") != "nosniff" || resp.Header.Get("X-Frame-Options") != "DENY" {
			t.Fatalf("missing security headers: %+v", resp.Header)
		}
		var errBody map[string]string
		_ = json.NewDecoder(resp.Body).Decode(&errBody)
		if errBody["error"] != "invalid JSON request body" {
			t.Fatalf("expected sanitized JSON error, got %q", errBody["error"])
		}
	})
}
