package observability

import (
	"bytes"
	"fmt"
	"io"
	"log/slog"
	"net/http"
	"sort"
	"strings"
	"sync"
	"sync/atomic"
	"time"
)

var latencyBucketsMs = []float64{1, 5, 10, 25, 50, 100, 250, 500, 1000, 2500}

type latencyHist struct {
	buckets [11]atomic.Uint64 // len(latencyBucketsMs) + 1 (+Inf)
	count   atomic.Uint64
	sumNs   atomic.Uint64
}

func (h *latencyHist) observe(d time.Duration) {
	var ns uint64
	if raw := d.Nanoseconds(); raw > 0 {
		ns = uint64(raw)
	}
	ms := float64(ns) / 1e6
	for i, bound := range latencyBucketsMs {
		if ms <= bound {
			h.buckets[i].Add(1)
		}
	}
	h.buckets[len(latencyBucketsMs)].Add(1)
	h.count.Add(1)
	h.sumNs.Add(ns)
}

func (h *latencyHist) writeProm(buf *bytes.Buffer, name, help string) {
	fmt.Fprintf(buf, "# HELP %s %s\n# TYPE %s histogram\n", name, help, name)
	for i, bound := range latencyBucketsMs {
		fmt.Fprintf(buf, "%s_bucket{le=\"%g\"} %d\n", name, bound, h.buckets[i].Load())
	}
	fmt.Fprintf(buf, "%s_bucket{le=\"+Inf\"} %d\n", name, h.buckets[len(latencyBucketsMs)].Load())
	fmt.Fprintf(buf, "%s_sum %.6f\n", name, float64(h.sumNs.Load())/1e6)
	fmt.Fprintf(buf, "%s_count %d\n", name, h.count.Load())
}

// Metrics mantém contadores, gauges e histogramas Prometheus do Game Engine sem dependências externas.
type Metrics struct {
	httpHist         latencyHist
	roundHist        latencyHist
	roundsOK         atomic.Uint64
	roundsErr        atomic.Uint64
	recoveryRuns     atomic.Uint64
	recoverySettled  atomic.Uint64
	recoveryCanceled atomic.Uint64
	activeSessions     atomic.Int64
	recoveryPending    atomic.Int64
	persistenceHealthy atomic.Int64
	inFlight           atomic.Int64

	mu         sync.RWMutex
	httpCounts map[string]*atomic.Uint64
}

// NewMetrics instancia coletores thread-safe de observabilidade local.
func NewMetrics() *Metrics {
	m := &Metrics{
		httpCounts: make(map[string]*atomic.Uint64),
	}
	m.persistenceHealthy.Store(1)
	return m
}

// ObserveHTTP registra latência e contagem por método, rota normalizada e status.
func (m *Metrics) ObserveHTTP(method, path string, status int, d time.Duration) {
	if m == nil {
		return
	}
	m.httpHist.observe(d)
	key := fmt.Sprintf("%s|%s|%d", method, normalizeRouteLabel(path), status)
	m.mu.RLock()
	ctr := m.httpCounts[key]
	m.mu.RUnlock()
	if ctr == nil {
		m.mu.Lock()
		ctr = m.httpCounts[key]
		if ctr == nil {
			ctr = &atomic.Uint64{}
			m.httpCounts[key] = ctr
		}
		m.mu.Unlock()
	}
	ctr.Add(1)
}

func normalizeRouteLabel(path string) string {
	switch path {
	case "/healthz", "/readyz", "/openapi.yaml", "/metrics",
		"/v1/models", "/v1/sessions", "/v1/rounds", "/v1/verify",
		"/v1/recovery/status", "/v1/recovery/run":
		return path
	}
	if strings.HasPrefix(path, "/v1/rounds/") {
		if strings.HasSuffix(path, "/result") {
			return "/v1/rounds/{round_id}/result"
		}
		return "/v1/rounds/{round_id}"
	}
	if strings.HasPrefix(path, "/v1/sessions/") && strings.HasSuffix(path, "/rotate-seed") {
		return "/v1/sessions/{session_id}/rotate-seed"
	}
	return "__other__"
}

// ObserveRound registra duração e resultado agregado da execução de uma rodada.
func (m *Metrics) ObserveRound(d time.Duration, ok bool) {
	if m == nil {
		return
	}
	m.roundHist.observe(d)
	if ok {
		m.roundsOK.Add(1)
	} else {
		m.roundsErr.Add(1)
	}
}

// ObserveRecovery registra execução do reconciliador/saga de recuperação.
func (m *Metrics) ObserveRecovery(settled, cancelled, pending int) {
	if m == nil {
		return
	}
	m.recoveryRuns.Add(1)
	if settled > 0 {
		m.recoverySettled.Add(uint64(settled))
	}
	if cancelled > 0 {
		m.recoveryCanceled.Add(uint64(cancelled))
	}
	m.recoveryPending.Store(int64(pending))
}

// SetActiveSessions atualiza o gauge de sessões ativas em memória.
func (m *Metrics) SetActiveSessions(n int) {
	if m != nil {
		m.activeSessions.Store(int64(n))
	}
}

// SetRecoveryPending atualiza o gauge de rodadas pendentes/em reconciliação.
func (m *Metrics) SetRecoveryPending(n int) {
	if m != nil {
		m.recoveryPending.Store(int64(n))
	}
}

// SetPersistenceHealthy atualiza o estado de saúde dos WALs locais (1=ok, 0=degradado).
func (m *Metrics) SetPersistenceHealthy(ok bool) {
	if m == nil {
		return
	}
	if ok {
		m.persistenceHealthy.Store(1)
	} else {
		m.persistenceHealthy.Store(0)
	}
}

// IncInFlight incrementa requisições HTTP em curso.
func (m *Metrics) IncInFlight() {
	if m != nil {
		m.inFlight.Add(1)
	}
}

// DecInFlight decrementa requisições HTTP em curso.
func (m *Metrics) DecInFlight() {
	if m != nil {
		m.inFlight.Add(-1)
	}
}

// Handler expõe as métricas no formato Prometheus text exposition (protegido por X-Admin-Key no server).
func (m *Metrics) Handler() http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, _ *http.Request) {
		var buf bytes.Buffer
		buf.WriteString("# HELP game_engine_http_requests_total Total HTTP requests processed.\n# TYPE game_engine_http_requests_total counter\n")
		m.mu.RLock()
		keys := make([]string, 0, len(m.httpCounts))
		for k := range m.httpCounts {
			keys = append(keys, k)
		}
		sort.Strings(keys)
		for _, k := range keys {
			parts := strings.SplitN(k, "|", 3)
			if len(parts) == 3 {
				fmt.Fprintf(&buf, "game_engine_http_requests_total{method=%q,path=%q,status=%q} %d\n", parts[0], parts[1], parts[2], m.httpCounts[k].Load())
			}
		}
		m.mu.RUnlock()

		m.httpHist.writeProm(&buf, "game_engine_http_duration_ms", "HTTP request latency in milliseconds.")
		fmt.Fprintf(&buf, "# HELP game_engine_rounds_total Total rounds attempted by outcome.\n# TYPE game_engine_rounds_total counter\n")
		fmt.Fprintf(&buf, "game_engine_rounds_total{result=\"ok\"} %d\n", m.roundsOK.Load())
		fmt.Fprintf(&buf, "game_engine_rounds_total{result=\"error\"} %d\n", m.roundsErr.Load())
		m.roundHist.writeProm(&buf, "game_engine_round_duration_ms", "PlayRound end-to-end duration in milliseconds.")
		fmt.Fprintf(&buf, "# HELP game_engine_recovery_runs_total Total recovery sweeps executed.\n# TYPE game_engine_recovery_runs_total counter\n")
		fmt.Fprintf(&buf, "game_engine_recovery_runs_total %d\n", m.recoveryRuns.Load())
		fmt.Fprintf(&buf, "# HELP game_engine_recovery_settled_total Rounds settled during recovery.\n# TYPE game_engine_recovery_settled_total counter\n")
		fmt.Fprintf(&buf, "game_engine_recovery_settled_total %d\n", m.recoverySettled.Load())
		fmt.Fprintf(&buf, "# HELP game_engine_recovery_cancelled_total Rounds cancelled during recovery.\n# TYPE game_engine_recovery_cancelled_total counter\n")
		fmt.Fprintf(&buf, "game_engine_recovery_cancelled_total %d\n", m.recoveryCanceled.Load())
		fmt.Fprintf(&buf, "# HELP game_engine_active_sessions Current active sessions in registry.\n# TYPE game_engine_active_sessions gauge\n")
		fmt.Fprintf(&buf, "game_engine_active_sessions %d\n", m.activeSessions.Load())
		fmt.Fprintf(&buf, "# HELP game_engine_recovery_pending Current pending/reconciliation rounds.\n# TYPE game_engine_recovery_pending gauge\n")
		fmt.Fprintf(&buf, "game_engine_recovery_pending %d\n", m.recoveryPending.Load())
		fmt.Fprintf(&buf, "# HELP game_engine_persistence_healthy Persistence WAL descriptor status (1=up, 0=down).\n# TYPE game_engine_persistence_healthy gauge\n")
		fmt.Fprintf(&buf, "game_engine_persistence_healthy %d\n", m.persistenceHealthy.Load())
		fmt.Fprintf(&buf, "# HELP game_engine_http_in_flight Current in-flight HTTP requests.\n# TYPE game_engine_http_in_flight gauge\n")
		fmt.Fprintf(&buf, "game_engine_http_in_flight %d\n", m.inFlight.Load())

		w.Header().Set("Content-Type", "text/plain; version=0.0.4; charset=utf-8")
		w.WriteHeader(http.StatusOK)
		_, _ = w.Write(buf.Bytes())
	})
}

// NewRedactedJSONLogger cria logger JSON estruturado redigindo tokens, chaves e server_seed.
func NewRedactedJSONLogger(w io.Writer) *slog.Logger {
	if w == nil {
		w = io.Discard
	}
	return slog.New(slog.NewJSONHandler(w, &slog.HandlerOptions{
		Level: slog.LevelInfo,
		ReplaceAttr: func(_ []string, a slog.Attr) slog.Attr {
			if isSensitiveLogKey(a.Key) {
				return slog.String(a.Key, "[REDACTED]")
			}
			return a
		},
	}))
}

func isSensitiveLogKey(k string) bool {
	lk := strings.ToLower(strings.TrimSpace(k))
	for _, needle := range []string{"token", "secret", "password", "authorization", "api_key", "admin_key", "server_seed", "serverseed"} {
		if strings.Contains(lk, needle) {
			return true
		}
	}
	return false
}
