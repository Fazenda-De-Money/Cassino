package api_test

import (
	"context"
	"encoding/json"
	"io"
	"net"
	"net/http"
	"net/http/httptest"
	"net/url"
	"sync"
	"sync/atomic"
	"testing"
	"time"

	"github.com/core-zero/financial-core/internal/api"
	"github.com/core-zero/financial-core/internal/cache"
	"github.com/core-zero/financial-core/internal/ledger"
	"github.com/core-zero/financial-core/internal/telemetry"
	"github.com/core-zero/financial-core/internal/testutil"
	"github.com/jackc/pgx/v5/pgxpool"
)

type tcpFaultProxy struct {
	target    string
	ln        net.Listener
	reject    atomic.Bool
	latencyNs atomic.Int64

	mu    sync.Mutex
	conns map[net.Conn]struct{}
	wg    sync.WaitGroup
}

func startTCPFaultProxy(t *testing.T, target string) *tcpFaultProxy {
	t.Helper()
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatalf("listen proxy: %v", err)
	}
	p := &tcpFaultProxy{
		target: target,
		ln:     ln,
		conns:  make(map[net.Conn]struct{}),
	}
	p.wg.Add(1)
	go p.acceptLoop()
	t.Cleanup(func() { p.Close() })
	return p
}

func (p *tcpFaultProxy) Addr() string               { return p.ln.Addr().String() }
func (p *tcpFaultProxy) SetReject(v bool)           { p.reject.Store(v) }
func (p *tcpFaultProxy) SetLatency(d time.Duration) { p.latencyNs.Store(d.Nanoseconds()) }

func (p *tcpFaultProxy) DropActiveConns() {
	p.mu.Lock()
	defer p.mu.Unlock()
	for c := range p.conns {
		_ = c.Close()
	}
}

func (p *tcpFaultProxy) Close() {
	_ = p.ln.Close()
	p.DropActiveConns()
	p.wg.Wait()
}

func (p *tcpFaultProxy) acceptLoop() {
	defer p.wg.Done()
	for {
		client, err := p.ln.Accept()
		if err != nil {
			return
		}
		if p.reject.Load() {
			_ = client.Close()
			continue
		}
		up, err := net.DialTimeout("tcp", p.target, 2*time.Second)
		if err != nil {
			_ = client.Close()
			continue
		}
		p.track(client)
		p.track(up)
		p.wg.Add(2)
		go p.pipe(client, up)
		go p.pipe(up, client)
	}
}

func (p *tcpFaultProxy) track(c net.Conn) {
	p.mu.Lock()
	p.conns[c] = struct{}{}
	p.mu.Unlock()
}

func (p *tcpFaultProxy) untrack(c net.Conn) {
	p.mu.Lock()
	delete(p.conns, c)
	p.mu.Unlock()
}

func (p *tcpFaultProxy) pipe(dst, src net.Conn) {
	defer p.wg.Done()
	defer func() {
		_ = dst.Close()
		_ = src.Close()
		p.untrack(dst)
		p.untrack(src)
	}()
	buf := make([]byte, 32*1024)
	for {
		n, rErr := src.Read(buf)
		if n > 0 {
			if d := time.Duration(p.latencyNs.Load()); d > 0 {
				time.Sleep(d)
			}
			if _, wErr := dst.Write(buf[:n]); wErr != nil {
				return
			}
		}
		if rErr != nil && rErr != io.EOF {
			return
		}
		if rErr == io.EOF {
			return
		}
	}
}

func TestChaosResilience_TCPFaultInjection(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	t.Cleanup(cancel)

	env, err := testutil.StartEnv(ctx, 16)
	if err != nil {
		t.Fatalf("StartEnv: %v", err)
	}
	t.Cleanup(env.Close)

	u, err := url.Parse(env.PGDSN)
	if err != nil {
		t.Fatal(err)
	}
	pgProxy := startTCPFaultProxy(t, u.Host)
	u.Host = pgProxy.Addr()

	pool, err := pgxpool.New(ctx, u.String())
	if err != nil {
		t.Fatalf("pgxpool through proxy: %v", err)
	}
	t.Cleanup(pool.Close)

	var redisProxy *tcpFaultProxy
	var cc *cache.Client
	if env.RedisAddr != "" {
		redisProxy = startTCPFaultProxy(t, env.RedisAddr)
		cc = cache.New(redisProxy.Addr(), 5*time.Minute)
		t.Cleanup(func() { _ = cc.Close() })
	}

	tel, err := telemetry.New("core-zero-chaos", pool)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { _ = tel.Shutdown(context.Background()) })

	svc := ledger.NewService(pool, cc, tel)
	if err := svc.SeedSystemAccounts(ctx); err != nil {
		t.Fatal(err)
	}
	srv := api.NewServer(svc, pool, cc, tel, nil, api.AuthConfig{
		ClientAPIKey: "test-client-key",
		AdminAPIKey:  "test-admin-key",
	})
	ts := httptest.NewServer(srv.Handler())
	t.Cleanup(ts.Close)

	// Cria duas carteiras e credita 1000 na origem.
	w1Res := doReqWithKey(t, http.MethodPost, ts.URL+"/v1/wallets", "ch-cw-1", "test-client-key", map[string]any{"owner_id": "chaos-p1"})
	var w1 ledger.WalletDTO
	_ = json.NewDecoder(w1Res.Body).Decode(&w1)
	_ = w1Res.Body.Close()

	w2Res := doReqWithKey(t, http.MethodPost, ts.URL+"/v1/wallets", "ch-cw-2", "test-client-key", map[string]any{"owner_id": "chaos-p2"})
	var w2 ledger.WalletDTO
	_ = json.NewDecoder(w2Res.Body).Decode(&w2)
	_ = w2Res.Body.Close()

	gRes := doReqWithKey(t, http.MethodPost, ts.URL+"/v1/grants", "ch-gr-1", "test-admin-key", map[string]any{
		"wallet_id": w1.ID, "amount": 1000, "reference_id": "chaos-seed",
	})
	_ = gRes.Body.Close()
	if gRes.StatusCode != http.StatusCreated {
		t.Fatalf("grant failed: %d", gRes.StatusCode)
	}

	// Cenário 1: Queda do Redis -> /readyz marca degraded, mas core financeiro segue fail-open.
	if redisProxy != nil {
		redisProxy.SetReject(true)
		redisProxy.DropActiveConns()

		rzResp, err := http.Get(ts.URL + "/readyz")
		if err != nil {
			t.Fatal(err)
		}
		var rz map[string]string
		_ = json.NewDecoder(rzResp.Body).Decode(&rz)
		_ = rzResp.Body.Close()
		if rzResp.StatusCode != http.StatusOK || rz["redis"] != "degraded" {
			t.Fatalf("expected /readyz 200 redis=degraded during Redis outage, got %d %+v", rzResp.StatusCode, rz)
		}

		trResp := doReqWithKey(t, http.MethodPost, ts.URL+"/v1/transfers", "ch-tr-redis-down", "test-client-key", map[string]any{
			"from_wallet_id": w1.ID, "to_wallet_id": w2.ID, "amount": 100, "reference_id": "redis-down",
		})
		_ = trResp.Body.Close()
		if trResp.StatusCode != http.StatusCreated {
			t.Fatalf("expected transfer 201 fail-open during Redis outage, got %d", trResp.StatusCode)
		}
		redisProxy.SetReject(false)
	}

	// Cenário 2: Latência injetada no Postgres (40ms).
	pgProxy.SetLatency(40 * time.Millisecond)
	latResp := doReqWithKey(t, http.MethodPost, ts.URL+"/v1/transfers", "ch-tr-lat", "test-client-key", map[string]any{
		"from_wallet_id": w1.ID, "to_wallet_id": w2.ID, "amount": 50, "reference_id": "pg-latency",
	})
	_ = latResp.Body.Close()
	if latResp.StatusCode != http.StatusCreated {
		t.Fatalf("expected transfer 201 under PG latency spike, got %d", latResp.StatusCode)
	}
	pgProxy.SetLatency(0)

	// Cenário 3: Desconexão de Postgres seguida de retry idempotente.
	pgProxy.SetReject(true)
	pgProxy.DropActiveConns()
	failResp := doReqWithKey(t, http.MethodPost, ts.URL+"/v1/transfers", "ch-tr-recover", "test-client-key", map[string]any{
		"from_wallet_id": w1.ID, "to_wallet_id": w2.ID, "amount": 200, "reference_id": "pg-recover",
	})
	_ = failResp.Body.Close()
	if failResp.StatusCode != http.StatusInternalServerError {
		t.Fatalf("expected 500 during total PG disconnect, got %d", failResp.StatusCode)
	}

	pgProxy.SetReject(false)
	// Aguarda janela mínima de reconexão do pgxpool e reenvia com mesma Idempotency-Key.
	recResp := doReqWithKey(t, http.MethodPost, ts.URL+"/v1/transfers", "ch-tr-recover", "test-client-key", map[string]any{
		"from_wallet_id": w1.ID, "to_wallet_id": w2.ID, "amount": 200, "reference_id": "pg-recover",
	})
	_ = recResp.Body.Close()
	if recResp.StatusCode != http.StatusCreated {
		t.Fatalf("expected 201 on idempotent retry after PG recovery, got %d", recResp.StatusCode)
	}

	// Verifica saldos finais e reconciliação integral após todas as falhas.
	gotW1, err := svc.GetWallet(ctx, w1.ID)
	if err != nil {
		t.Fatal(err)
	}
	expectedW1 := int64(1000 - 50 - 200)
	if redisProxy != nil {
		expectedW1 -= 100
	}
	if gotW1.AvailableBalance != expectedW1 {
		t.Fatalf("expected w1 balance=%d after chaos suite, got %d", expectedW1, gotW1.AvailableBalance)
	}

	rep, err := svc.RunReconciliation(ctx, ledger.Actor{Type: "admin", ID: "chaos-check"})
	if err != nil || rep.Status != "PASSED" || rep.DiscrepancyCount != 0 {
		t.Fatalf("reconciliation failed after chaos: %+v err=%v", rep, err)
	}
}
