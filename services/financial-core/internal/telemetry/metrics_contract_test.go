package telemetry_test

import (
	"context"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/core-zero/financial-core/internal/domain"
	"github.com/core-zero/financial-core/internal/telemetry"
)

func TestMetricsContract_PrometheusExportAndLowCardinality(t *testing.T) {
	tel, err := telemetry.New("core-zero-metrics-contract", nil)
	if err != nil {
		t.Fatalf("telemetry.New: %v", err)
	}
	t.Cleanup(func() { _ = tel.Shutdown(context.Background()) })

	ctx := context.Background()
	tel.Observe(ctx, "transfer", time.Now().Add(-5*time.Millisecond), nil)
	tel.Observe(ctx, "transfer", time.Now().Add(-2*time.Millisecond), domain.ErrInsufficientFunds)
	tel.ObserveHotBatch(ctx, 16, 2*time.Millisecond)
	tel.ObserveHotBatchTx(ctx, "ok", 15)
	tel.ObserveHotBatchTx(ctx, "error", 1)
	tel.ObserveHotBatchRejected(ctx, "queue_full")
	tel.ObserveOutboxDispatch(ctx, "published", 10)
	tel.SetOutboxBacklog(map[string]int64{"PENDING": 2, "DEAD_LETTER": 0})
	tel.ObserveReconciliationDiscrepancies(ctx, 0)
	tel.ObserveIdempotencyPruned(ctx, 25)

	req := httptest.NewRequest(http.MethodGet, "/metrics", nil)
	rec := httptest.NewRecorder()
	tel.MetricsHandler.ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200 on /metrics, got %d", rec.Code)
	}
	body := rec.Body.String()

	requiredFamilies := []string{
		"corezero_operation_duration_ms",
		"corezero_operations_total",
		"corezero_errors_total",
		"corezero_hot_batch_size",
		"corezero_hot_batch_wait_ms",
		"corezero_hot_batch_tx_total",
		"corezero_hot_batch_rejected_total",
		"corezero_outbox_dispatch_total",
		"corezero_outbox_backlog",
		"corezero_reconciliation_discrepancies_total",
		"corezero_idempotency_pruned_total",
	}
	for _, metricName := range requiredFamilies {
		if !strings.Contains(body, metricName) {
			t.Fatalf("expected Prometheus metric %q in /metrics scrape output", metricName)
		}
	}

	forbiddenLabels := []string{
		"wallet_id=",
		"owner_id=",
		"actor_id=",
		"api_key=",
		"secret=",
		"token=",
	}
	for _, label := range forbiddenLabels {
		if strings.Contains(body, label) {
			t.Fatalf("forbidden high-cardinality/sensitive label %q exported in /metrics", label)
		}
	}
}
