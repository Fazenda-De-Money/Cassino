package telemetry

import (
	"context"
	"errors"
	"net/http"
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

	latencyHist   metric.Float64Histogram
	trafficCount  metric.Int64Counter
	errorCount    metric.Int64Counter
	poolSatReg    metric.Registration
}

func New(serviceName string, pool *pgxpool.Pool) (*Telemetry, error) {
	res, err := resource.Merge(
		resource.Default(),
		resource.NewWithAttributes(
			semconv.SchemaURL,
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

	return &Telemetry{
		Tracer:         tp.Tracer(serviceName),
		TracerProvider: tp,
		MeterProvider:  mp,
		MetricsHandler: promhttp.HandlerFor(reg, promhttp.HandlerOpts{}),
		latencyHist:    latencyHist,
		trafficCount:   trafficCount,
		errorCount:     errorCount,
		poolSatReg:     poolReg,
	}, nil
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

func (t *Telemetry) Shutdown(ctx context.Context) error {
	if t == nil {
		return nil
	}
	if t.poolSatReg != nil {
		_ = t.poolSatReg.Unregister()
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
