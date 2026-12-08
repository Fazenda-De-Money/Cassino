package telemetry

import (
	"context"
	"errors"
	"net/http"
	"sync"
	"time"

	"github.com/core-zero/financial-core/internal/domain"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/promhttp"
	"go.opentelemetry.io/otel"
	"go.opentelemetry.io/otel/attribute"
	"go.opentelemetry.io/otel/codes"
	promexporter "go.opentelemetry.io/otel/exporters/prometheus"
	"go.opentelemetry.io/otel/metric"
	"go.opentelemetry.io/otel/propagation"
	sdkmetric "go.opentelemetry.io/otel/sdk/metric"
	"go.opentelemetry.io/otel/sdk/resource"
	sdktrace "go.opentelemetry.io/otel/sdk/trace"
	semconv "go.opentelemetry.io/otel/semconv/v1.26.0"
	"go.opentelemetry.io/otel/trace"
)

// Telemetry encapsula Tracer, Meter (4 Golden Signals) e handler /metrics do Prometheus.
type Telemetry struct {
	Tracer         trace.Tracer
	TracerProvider *sdktrace.TracerProvider
	MeterProvider  *sdkmetric.MeterProvider
	MetricsHandler http.Handler

	latencyHist         metric.Float64Histogram
	trafficCount        metric.Int64Counter
	errorCount          metric.Int64Counter
	hotBatchSizeHist    metric.Int64Histogram
	hotBatchWaitHist    metric.Float64Histogram
	hotBatchTxCount     metric.Int64Counter
	hotBatchRejectCount metric.Int64Counter
	outboxDispatchCount metric.Int64Counter
	reconDiscCount      metric.Int64Counter
	idempPrunedCount    metric.Int64Counter
	poolSatReg          metric.Registration
	outboxBacklogReg    metric.Registration

	outboxBacklogMu sync.RWMutex
	outboxBacklog   map[string]int64
}

func New(serviceName string, pool *pgxpool.Pool) (*Telemetry, error) {
	res, err := resource.Merge(
		resource.Default(),
		resource.NewSchemaless(
			semconv.ServiceName(serviceName),
		),
	)
	if err != nil {
		return nil, err
	}

	tp := sdktrace.NewTracerProvider(
		sdktrace.WithResource(res),
		sdktrace.WithSampler(sdktrace.AlwaysSample()),
	)
	otel.SetTracerProvider(tp)
	otel.SetTextMapPropagator(propagation.TraceContext{})

	reg := prometheus.NewRegistry()
	exp, err := promexporter.New(promexporter.WithRegisterer(reg))
	if err != nil {
		_ = tp.Shutdown(context.Background())
		return nil, err
	}

	mp := sdkmetric.NewMeterProvider(
		sdkmetric.WithResource(res),
		sdkmetric.WithReader(exp),
	)
	otel.SetMeterProvider(mp)

	meter := mp.Meter(serviceName)
	latencyHist, err := meter.Float64Histogram(
		"corezero_operation_duration_ms",
		metric.WithDescription("Operation duration in milliseconds split by result"),
		metric.WithUnit("ms"),
		metric.WithExplicitBucketBoundaries(1, 2, 5, 10, 25, 50, 100, 250, 500, 1000, 2500, 5000),
	)
	if err != nil {
		return nil, err
	}

	trafficCount, err := meter.Int64Counter(
		"corezero_operations_total",
		metric.WithDescription("Total financial and API operations"),
	)
	if err != nil {
		return nil, err
	}

	errorCount, err := meter.Int64Counter(
		"corezero_errors_total",
		metric.WithDescription("Total errors classified by low-cardinality error_type"),
	)
	if err != nil {
		return nil, err
	}

	hotBatchSizeHist, err := meter.Int64Histogram(
		"corezero_hot_batch_size",
		metric.WithDescription("Number of transfers executed per hot-lane microbatch"),
		metric.WithExplicitBucketBoundaries(1, 2, 4, 8, 16, 32, 64),
	)
	if err != nil {
		return nil, err
	}
	hotBatchWaitHist, err := meter.Float64Histogram(
		"corezero_hot_batch_wait_ms",
		metric.WithDescription("Hot-lane microbatch queue wait plus execution duration in ms"),
		metric.WithUnit("ms"),
	)
	if err != nil {
		return nil, err
	}
	hotBatchTxCount, err := meter.Int64Counter(
		"corezero_hot_batch_tx_total",
		metric.WithDescription("Total transfers processed via hot-lane microbatcher by result"),
	)
	if err != nil {
		return nil, err
	}
	hotBatchRejectCount, err := meter.Int64Counter(
		"corezero_hot_batch_rejected_total",
		metric.WithDescription("Total hot-lane submissions rejected or bypassed by reason"),
	)
	if err != nil {
		return nil, err
	}
	outboxDispatchCount, err := meter.Int64Counter(
		"corezero_outbox_dispatch_total",
		metric.WithDescription("Total outbox dispatch attempts by outcome"),
	)
	if err != nil {
		return nil, err
	}
	reconDiscCount, err := meter.Int64Counter(
		"corezero_reconciliation_discrepancies_total",
		metric.WithDescription("Total discrepancies detected during accounting reconciliation"),
	)
	if err != nil {
		return nil, err
	}
	idempPrunedCount, err := meter.Int64Counter(
		"corezero_idempotency_pruned_total",
		metric.WithDescription("Total expired idempotency keys pruned by retention worker"),
	)
	if err != nil {
		return nil, err
	}

	var poolReg metric.Registration
	if pool != nil {
		gauge, err := meter.Float64ObservableGauge(
			"corezero_db_pool_used_pct",
			metric.WithDescription("PostgreSQL connection pool saturation percentage"),
			metric.WithUnit("%"),
		)
		if err != nil {
			return nil, err
		}
		poolReg, err = meter.RegisterCallback(func(_ context.Context, obs metric.Observer) error {
			st := pool.Stat()
			maxConns := st.MaxConns()
			var pct float64
			if maxConns > 0 {
				pct = (float64(st.AcquiredConns()) / float64(maxConns)) * 100.0
			}
			obs.ObserveFloat64(gauge, pct, metric.WithAttributes(attribute.String("resource", "pgxpool")))
			return nil
		}, gauge)
		if err != nil {
			return nil, err
		}
	}

	t := &Telemetry{
		Tracer:              tp.Tracer(serviceName),
		TracerProvider:      tp,
		MeterProvider:       mp,
		MetricsHandler:      promhttp.HandlerFor(reg, promhttp.HandlerOpts{}),
		latencyHist:         latencyHist,
		trafficCount:        trafficCount,
		errorCount:          errorCount,
		hotBatchSizeHist:    hotBatchSizeHist,
		hotBatchWaitHist:    hotBatchWaitHist,
		hotBatchTxCount:     hotBatchTxCount,
		hotBatchRejectCount: hotBatchRejectCount,
		outboxDispatchCount: outboxDispatchCount,
		reconDiscCount:      reconDiscCount,
		idempPrunedCount:    idempPrunedCount,
		poolSatReg:          poolReg,
		outboxBacklog:       make(map[string]int64),
	}
	backlogGauge, err := meter.Int64ObservableGauge(
		"corezero_outbox_backlog",
		metric.WithDescription("Latest observed outbox backlog grouped by status"),
	)
	if err != nil {
		return nil, err
	}
	t.outboxBacklogReg, err = meter.RegisterCallback(func(_ context.Context, obs metric.Observer) error {
		t.outboxBacklogMu.RLock()
		defer t.outboxBacklogMu.RUnlock()
		for status, total := range t.outboxBacklog {
			obs.ObserveInt64(backlogGauge, total, metric.WithAttributes(attribute.String("status", status)))
		}
		return nil
	}, backlogGauge)
	if err != nil {
		return nil, err
	}
	return t, nil
}

// Observe registra tráfego, latência separada por success/error e erro tipado para um span.
func (t *Telemetry) Observe(ctx context.Context, op string, start time.Time, err error) {
	if t == nil {
		return
	}
	durMs := float64(time.Since(start).Nanoseconds()) / 1e6
	result := "success"
	if err != nil {
		result = "error"
	}

	t.trafficCount.Add(ctx, 1, metric.WithAttributes(attribute.String("operation", op)))
	t.latencyHist.Record(ctx, durMs, metric.WithAttributes(
		attribute.String("operation", op),
		attribute.String("result", result),
	))

	span := trace.SpanFromContext(ctx)
	if err != nil {
		errType := ClassifyError(err)
		t.errorCount.Add(ctx, 1, metric.WithAttributes(
			attribute.String("operation", op),
			attribute.String("error_type", errType),
		))
		span.RecordError(err)
		span.SetStatus(codes.Error, errType)
	} else {
		span.SetStatus(codes.Ok, "")
	}
}

// ClassifyError mapeia erros para um enum estável de baixa cardinalidade.
func ClassifyError(err error) string {
	switch {
	case err == nil:
		return "none"
	case errors.Is(err, domain.ErrInsufficientFunds):
		return "insufficient_funds"
	case errors.Is(err, domain.ErrIdempotencyConflict):
		return "idempotency_conflict"
	case errors.Is(err, domain.ErrInvalidAmount), errors.Is(err, domain.ErrInvalidInput),
		errors.Is(err, domain.ErrCurrencyMismatch), errors.Is(err, domain.ErrSameWallet),
		errors.Is(err, domain.ErrIdempotencyKeyRequired), errors.Is(err, domain.ErrCaptureExceedsReserve):
		return "validation"
	case errors.Is(err, domain.ErrWalletNotFound), errors.Is(err, domain.ErrTransactionNotFound),
		errors.Is(err, domain.ErrReservationNotFound):
		return "not_found"
	case errors.Is(err, domain.ErrAlreadyReversed), errors.Is(err, domain.ErrReservationNotPending),
		errors.Is(err, domain.ErrReservationExpired), errors.Is(err, domain.ErrAccountFrozen),
		errors.Is(err, domain.ErrWalletAlreadyExists):
		return "state_conflict"
	case errors.Is(err, context.DeadlineExceeded):
		return "timeout"
	default:
		return "internal"
	}
}

// InjectHeaders injeta W3C traceparent em um mapa de cabeçalhos para Outbox.
func InjectHeaders(ctx context.Context) map[string]string {
	carrier := propagation.MapCarrier{}
	otel.GetTextMapPropagator().Inject(ctx, carrier)
	return map[string]string(carrier)
}

func (t *Telemetry) ObserveHotBatch(ctx context.Context, batchSize int, queueWait time.Duration) {
	if t == nil {
		return
	}
	t.hotBatchSizeHist.Record(ctx, int64(batchSize))
	t.hotBatchWaitHist.Record(ctx, float64(queueWait.Nanoseconds())/1e6)
}

func (t *Telemetry) ObserveHotBatchTx(ctx context.Context, result string, count int64) {
	if t == nil || count <= 0 {
		return
	}
	t.hotBatchTxCount.Add(ctx, count, metric.WithAttributes(attribute.String("result", result)))
}

func (t *Telemetry) ObserveHotBatchRejected(ctx context.Context, reason string) {
	if t == nil {
		return
	}
	t.hotBatchRejectCount.Add(ctx, 1, metric.WithAttributes(attribute.String("reason", reason)))
}

func (t *Telemetry) ObserveOutboxDispatch(ctx context.Context, outcome string, count int64) {
	if t == nil || count <= 0 {
		return
	}
	t.outboxDispatchCount.Add(ctx, count, metric.WithAttributes(attribute.String("outcome", outcome)))
}

func (t *Telemetry) SetOutboxBacklog(counts map[string]int64) {
	if t == nil {
		return
	}
	t.outboxBacklogMu.Lock()
	defer t.outboxBacklogMu.Unlock()
	for k := range t.outboxBacklog {
		delete(t.outboxBacklog, k)
	}
	for k, v := range counts {
		t.outboxBacklog[k] = v
	}
}

func (t *Telemetry) ObserveReconciliationDiscrepancies(ctx context.Context, count int64) {
	if t == nil || count < 0 {
		return
	}
	t.reconDiscCount.Add(ctx, count)
}

func (t *Telemetry) ObserveIdempotencyPruned(ctx context.Context, count int64) {
	if t == nil || count <= 0 {
		return
	}
	t.idempPrunedCount.Add(ctx, count)
}

func (t *Telemetry) Shutdown(ctx context.Context) error {
	if t == nil {
		return nil
	}
	if t.poolSatReg != nil {
		_ = t.poolSatReg.Unregister()
	}
	if t.outboxBacklogReg != nil {
		_ = t.outboxBacklogReg.Unregister()
	}
	var firstErr error
	if err := t.MeterProvider.Shutdown(ctx); err != nil {
		firstErr = err
	}
	if err := t.TracerProvider.Shutdown(ctx); err != nil && firstErr == nil {
		firstErr = err
	}
	return firstErr
}
