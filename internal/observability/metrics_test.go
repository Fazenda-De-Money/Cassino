package observability

import (
	"bytes"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync"
	"testing"
	"time"
)

func TestMetrics_PrometheusFormatAndConcurrency(t *testing.T) {
	m := NewMetrics()

	var wg sync.WaitGroup
	for i := 0; i < 8; i++ {
		wg.Add(1)
		go func(id int) {
			defer wg.Done()
			for j := 0; j < 25; j++ {
				m.ObserveHTTP("POST", "/v1/rounds", 200, 2*time.Millisecond)
				m.ObserveRound(3*time.Millisecond, j%5 != 0)
				m.ObserveRecovery(1, 0, id%2)
				m.SetActiveSessions(id + 1)
			}
		}(i)
	}
	wg.Wait()

	req := httptest.NewRequest(http.MethodGet, "/metrics", nil)
	rr := httptest.NewRecorder()
	m.Handler().ServeHTTP(rr, req)

	if rr.Code != http.StatusOK {
		t.Fatalf("metrics status want 200, got %d", rr.Code)
	}
	ct := rr.Header().Get("Content-Type")
	if !strings.Contains(ct, "text/plain; version=0.0.4") {
		t.Fatalf("unexpected metrics Content-Type: %s", ct)
	}
	body := rr.Body.String()
	for _, needle := range []string{
		`game_engine_http_requests_total{method="POST",path="/v1/rounds",status="200"} 200`,
		`game_engine_http_duration_ms_count 200`,
		`game_engine_rounds_total{result="ok"} 160`,
		`game_engine_rounds_total{result="error"} 40`,
		`game_engine_round_duration_ms_count 200`,
		`game_engine_recovery_runs_total 200`,
		`game_engine_recovery_settled_total 200`,
	} {
		if !strings.Contains(body, needle) {
			t.Fatalf("expected metric line %q in:\n%s", needle, body)
		}
	}
}

func TestRedactedJSONLogger_RedactsSecrets(t *testing.T) {
	var buf bytes.Buffer
	log := NewRedactedJSONLogger(&buf)
	log.Info("audit_check",
		"session_token", "tok_secret_value_123",
		"x_admin_key", "admin_secret_456",
		"server_seed", "deadbeefcafe",
		"round_id", "r-safe-1",
	)
	out := buf.String()
	for _, leaked := range []string{"tok_secret_value_123", "admin_secret_456", "deadbeefcafe"} {
		if strings.Contains(out, leaked) {
			t.Fatalf("secret %q leaked into log output: %s", leaked, out)
		}
	}
	if !strings.Contains(out, "r-safe-1") || strings.Count(out, "[REDACTED]") != 3 {
		t.Fatalf("expected 3 redactions and intact round_id, got: %s", out)
	}
}
