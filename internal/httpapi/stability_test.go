package httpapi

import (
	"bytes"
	"context"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"os"
	"path/filepath"
	"runtime"
	"strconv"
	"strings"
	"sync"
	"testing"
	"time"

	"core-zero/internal/audit"
	"core-zero/internal/auth"
	"core-zero/internal/engine"
	"core-zero/internal/ledger"
	"core-zero/internal/model"
	"core-zero/internal/observability"
	"core-zero/internal/rng"
	"core-zero/internal/wallet"
)

func countOpenFDs(t *testing.T) int {
	t.Helper()
	entries, err := os.ReadDir("/proc/self/fd")
	if err != nil {
		t.Skipf("/proc/self/fd unavailable: %v", err)
	}
	return len(entries)
}

func TestStability_NoGoroutineOrFDLeakAcrossCycles(t *testing.T) {
	// Estabiliza goroutines de background do runtime antes de medir baseline
	runtime.GC()
	time.Sleep(20 * time.Millisecond)
	baseGoroutines := runtime.NumGoroutine()
	baseFDs := countOpenFDs(t)

	for cycle := 0; cycle < 5; cycle++ {
		dir := t.TempDir()
		l := ledger.New()
		_, _, _ = l.GrantCredits("h-st", ledger.SystemHouseAccount, "init", 10_000_000)
		_, _, _ = l.GrantCredits("p-st", ledger.PlayerAvailableAccount("player-st"), "init", 1_000_000)

		key := bytes.Repeat([]byte{0x11}, 32)
		seedWAL, seedEv, err := rng.OpenSeedWALStoreWithOptions(filepath.Join(dir, "seeds.wal.jsonl"), rng.SeedWALOptions{
			SyncWAL: false, EncryptionKey: key,
		})
		if err != nil {
			t.Fatal(err)
		}
		rngProv, err := rng.NewCryptoProviderWithStore(seedWAL, seedEv)
		if err != nil {
			t.Fatal(err)
		}
		store, err := engine.NewRoundStore(filepath.Join(dir, "rounds.wal.jsonl"), false)
		if err != nil {
			t.Fatal(err)
		}
		auditLog, err := audit.NewLogger(filepath.Join(dir, "audit.jsonl"))
		if err != nil {
			t.Fatal(err)
		}
		reg := model.NewDefaultRegistry()
		eng, err := engine.NewEngine(rngProv, reg, wallet.NewLedgerAdapter(l), store, auditLog)
		if err != nil {
			t.Fatal(err)
		}

		prunerCtx, cancelPruner := context.WithCancel(context.Background())
		sessions := auth.NewSessionRegistry(100, 5*time.Minute)
		prunerDone := sessions.StartPruner(prunerCtx, 15*time.Millisecond)

		srv, err := NewServer(ServerConfig{
			Engine: eng, RNG: rngProv, Registry: reg, Wallet: wallet.NewLedgerAdapter(l),
			Sessions: sessions, Audit: auditLog, Metrics: observability.NewMetrics(), AdminKey: "adm-st",
		})
		if err != nil {
			t.Fatal(err)
		}
		ts := httptest.NewServer(srv.Handler())
		cli := &http.Client{Timeout: 3 * time.Second}

		resp, err := cli.Post(ts.URL+"/v1/sessions", "application/json", strings.NewReader(`{"player_id":"player-st"}`))
		if err != nil {
			t.Fatal(err)
		}
		var sOut struct {
			Session      auth.Session `json:"session"`
			SessionToken string       `json:"session_token"`
		}
		_ = json.NewDecoder(resp.Body).Decode(&sOut)
		_ = resp.Body.Close()

		for i := 0; i < 20; i++ {
			payload, _ := json.Marshal(map[string]any{
				"round_id": "st-" + strconv.Itoa(cycle) + "-" + strconv.Itoa(i),
				"session_id": sOut.Session.SessionID, "player_id": "player-st",
				"model_id": "coinflip", "stake": 100, "bet_params": map[string]any{"choice": "CARA"},
			})
			req, _ := http.NewRequest(http.MethodPost, ts.URL+"/v1/rounds", bytes.NewReader(payload))
			req.Header.Set("Content-Type", "application/json")
			req.Header.Set("X-Session-Token", sOut.SessionToken)
			r, err := cli.Do(req)
			if err != nil {
				t.Fatal(err)
			}
			_ = r.Body.Close()
		}

		_ = store.Compact()
		_ = rngProv.CompactWAL()
		cli.CloseIdleConnections()
		ts.Close()
		cancelPruner()
		<-prunerDone
		_ = store.Close()
		_ = seedWAL.Close()
		_ = auditLog.Close()
	}

	// Verifica ausência de vazamento de goroutines, FDs e heap limitado
	var afterG int
	for attempt := 0; attempt < 20; attempt++ {
		runtime.GC()
		afterG = runtime.NumGoroutine()
		if afterG <= baseGoroutines+2 {
			break
		}
		time.Sleep(15 * time.Millisecond)
	}
	if afterG > baseGoroutines+2 {
		t.Fatalf("goroutine leak detected: base=%d after=%d", baseGoroutines, afterG)
	}
	afterFDs := countOpenFDs(t)
	if afterFDs > baseFDs+1 {
		t.Fatalf("FD leak detected: base=%d after=%d", baseFDs, afterFDs)
	}
	var mem runtime.MemStats
	runtime.ReadMemStats(&mem)
	if mem.HeapAlloc > 64*1024*1024 {
		t.Fatalf("unexpected heap growth: HeapAlloc=%d bytes", mem.HeapAlloc)
	}
}

type blockingHealthWallet struct {
	wallet.Adapter
	started chan struct{}
	release chan struct{}
}

func (b *blockingHealthWallet) HealthCheck(ctx context.Context) error {
	select {
	case b.started <- struct{}{}:
	default:
	}
	select {
	case <-b.release:
		return nil
	case <-ctx.Done():
		return ctx.Err()
	}
}

func TestStability_SessionPrunerBackpressureAndLowCardinalityMetrics(t *testing.T) {
	// 1. Podador de sessões expiradas remove sessões vencidas
	sessions := auth.NewSessionRegistry(50, 15*time.Millisecond)
	for i := 0; i < 10; i++ {
		if _, err := sessions.CreateSession("player-"+strconv.Itoa(i), "seed-"+strconv.Itoa(i)); err != nil {
			t.Fatal(err)
		}
	}
	ctx, cancel := context.WithCancel(context.Background())
	done := sessions.StartPruner(ctx, 10*time.Millisecond)
	deadline := time.Now().Add(500 * time.Millisecond)
	for sessions.Count() > 0 && time.Now().Before(deadline) {
		time.Sleep(10 * time.Millisecond)
	}
	cancel()
	<-done
	if sessions.Count() != 0 {
		t.Fatalf("expected 0 active sessions after expiry prune, got %d", sessions.Count())
	}

	// 2. Backpressure MaxInFlight=1 e cardinalidade limitada em /metrics
	env := newHTTPTestEnv(t, 50)
	bw := &blockingHealthWallet{
		Adapter: env.wallet,
		started: make(chan struct{}, 4),
		release: make(chan struct{}),
	}
	reg := model.NewDefaultRegistry()
	store, _ := engine.NewRoundStore("", false)
	auditLog, _ := audit.NewLogger("")
	rngProv := rng.NewCryptoProvider()
	eng, _ := engine.NewEngine(rngProv, reg, bw, store, auditLog)
	srv, err := NewServer(ServerConfig{
		Engine: eng, RNG: rngProv, Registry: reg, Wallet: bw,
		Sessions: env.sessions, Audit: auditLog, Metrics: observability.NewMetrics(),
		AdminKey: env.adminKey, MaxInFlight: 1, RequestTimeout: 500 * time.Millisecond,
	})
	if err != nil {
		t.Fatal(err)
	}
	h := srv.Handler()

	var wg sync.WaitGroup
	wg.Add(1)
	go func() {
		defer wg.Done()
		_ = doJSONReq(t, h, http.MethodGet, "/readyz", nil, nil)
	}()
	<-bw.started
	busyRR := doJSONReq(t, h, http.MethodGet, "/healthz", nil, nil)
	close(bw.release)
	wg.Wait()
	if busyRR.Code != http.StatusServiceUnavailable {
		t.Fatalf("expected 503 server_busy when MaxInFlight=1 saturated, got %d", busyRR.Code)
	}

	// 200 URLs 404 distintas devem colapsar em uma única série __other__
	for i := 0; i < 200; i++ {
		_ = doJSONReq(t, h, http.MethodGet, "/unknown/path/"+strconv.Itoa(i), nil, nil)
	}
	metricsRR := doJSONReq(t, h, http.MethodGet, "/metrics", nil, map[string]string{"X-Admin-Key": env.adminKey})
	if metricsRR.Code != http.StatusOK {
		t.Fatalf("/metrics want 200, got %d", metricsRR.Code)
	}
	body := metricsRR.Body.String()
	if !strings.Contains(body, `path="__other__"`) || strings.Contains(body, `/unknown/path/`) {
		t.Fatalf("high-cardinality path leaked into /metrics:\n%s", body)
	}
}
