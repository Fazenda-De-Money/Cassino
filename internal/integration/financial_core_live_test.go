package integration_test

import (
	"bytes"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/http/httputil"
	"net/url"
	"path/filepath"
	"sort"
	"strconv"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"core-zero/internal/audit"
	"core-zero/internal/auth"
	"core-zero/internal/engine"
	"core-zero/internal/httpapi"
	"core-zero/internal/model"
	"core-zero/internal/observability"
	"core-zero/internal/rng"
	"core-zero/internal/verifier"
	"core-zero/internal/wallet"
)

type durableGameNode struct {
	seedWAL  *rng.SeedWALStore
	rngProv  *rng.CryptoProvider
	store    *engine.RoundStore
	auditLog *audit.Logger
	eng      *engine.Engine
	sessions *auth.SessionRegistry
	srv      *httpapi.Server
}

func openDurableGameNode(t *testing.T, dataDir, fcURL, fcKey, adminKey string, sessions *auth.SessionRegistry) *durableGameNode {
	t.Helper()
	seedWAL, events, err := rng.OpenSeedWALStore(filepath.Join(dataDir, "seeds.wal.jsonl"), true)
	if err != nil {
		t.Fatal(err)
	}
	rngProv, err := rng.NewCryptoProviderWithStore(seedWAL, events)
	if err != nil {
		t.Fatal(err)
	}
	store, err := engine.NewRoundStore(filepath.Join(dataDir, "rounds.wal.jsonl"), true)
	if err != nil {
		t.Fatal(err)
	}
	auditLog, err := audit.NewLogger(filepath.Join(dataDir, "audit.jsonl"))
	if err != nil {
		t.Fatal(err)
	}
	walAdapter, err := wallet.BuildRuntimeAdapter(wallet.ModeFinancialCore, wallet.Mission01Config{
		BaseURL:       fcURL,
		APIKey:        fcKey,
		Currency:      "FCRED",
		HouseOwnerID:  "system:house",
		ActorID:       "game-engine-it",
		Timeout:       5 * time.Second,
		MaxGETRetries: 1,
	}, nil)
	if err != nil {
		t.Fatal(err)
	}
	reg := model.NewDefaultRegistry()
	eng, err := engine.NewEngine(rngProv, reg, walAdapter, store, auditLog)
	if err != nil {
		t.Fatal(err)
	}
	if sessions == nil {
		sessions = auth.NewSessionRegistry(1000, 15*time.Minute)
	}
	srv, err := httpapi.NewServer(httpapi.ServerConfig{
		Engine:   eng,
		RNG:      rngProv,
		Registry: reg,
		Wallet:   walAdapter,
		Sessions: sessions,
		Audit:    auditLog,
		Metrics:  observability.NewMetrics(),
		AdminKey: adminKey,
	})
	if err != nil {
		t.Fatal(err)
	}
	return &durableGameNode{
		seedWAL:  seedWAL,
		rngProv:  rngProv,
		store:    store,
		auditLog: auditLog,
		eng:      eng,
		sessions: sessions,
		srv:      srv,
	}
}

func (n *durableGameNode) close() {
	if n.store != nil {
		_ = n.store.Close()
	}
	if n.seedWAL != nil {
		_ = n.seedWAL.Close()
	}
	if n.auditLog != nil {
		_ = n.auditLog.Close()
	}
}

func geJSON(t *testing.T, h http.Handler, method, path string, body any, headers map[string]string) *httptest.ResponseRecorder {
	t.Helper()
	var buf bytes.Buffer
	if body != nil {
		_ = json.NewEncoder(&buf).Encode(body)
	}
	req := httptest.NewRequest(method, path, &buf)
	req.Header.Set("Content-Type", "application/json")
	for k, v := range headers {
		req.Header.Set(k, v)
	}
	rr := httptest.NewRecorder()
	h.ServeHTTP(rr, req)
	return rr
}

func TestIntegration_LiveFinancialCoreAndPG17(t *testing.T) {
	fc := startEphemeralFinancialCore(t)

	// 1. Auth & ACL enforcement no Financial Core real (401 sem chave, 403 ClientAPIKey tentando grant / débito de system:house)
	code, _ := fc.fcJSON(http.MethodGet, "/v1/owners/system:house/wallet?currency=FCRED", "", "", nil)
	if code != http.StatusUnauthorized {
		t.Fatalf("missing key want 401, got %d", code)
	}
	p1WalletID := fc.createWalletAndGrant("player-live-1", 100_000)
	houseCode, houseRaw := fc.fcJSON(http.MethodGet, "/v1/owners/system:house/wallet?currency=FCRED", fc.adminKey, "", nil)
	if houseCode != http.StatusOK {
		t.Fatalf("house wallet lookup failed (%d): %s", houseCode, string(houseRaw))
	}
	var houseW struct {
		ID string `json:"id"`
	}
	_ = json.Unmarshal(houseRaw, &houseW)

	codeGrant403, _ := fc.fcJSON(http.MethodPost, "/v1/grants", fc.clientKey, "g-403", map[string]any{
		"wallet_id": p1WalletID, "amount": 100, "reference_id": "acl-test",
	})
	if codeGrant403 != http.StatusForbidden {
		t.Fatalf("client key grant want 403, got %d", codeGrant403)
	}
	codeDebitHouse403, _ := fc.fcJSON(http.MethodPost, "/v1/transfers", fc.clientKey, "tr-403", map[string]any{
		"from_wallet_id": houseW.ID, "to_wallet_id": p1WalletID, "amount": 100, "currency": "FCRED", "reference_id": "acl-house",
	})
	if codeDebitHouse403 != http.StatusForbidden {
		t.Fatalf("client key debiting system:house want 403, got %d", codeDebitHouse403)
	}

	// 2. Proxy reverso entre Game Engine e Financial Core real para permitir injeção de falha real no /capture
	targetURL, _ := url.Parse(fc.fcURL)
	rp := httputil.NewSingleHostReverseProxy(targetURL)
	var failCapture atomic.Bool
	proxySrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if failCapture.Load() && r.Method == http.MethodPost && strings.Contains(r.URL.Path, "/capture") {
			w.WriteHeader(http.StatusServiceUnavailable)
			_, _ = w.Write([]byte(`{"error":{"code":"injected_fault","message":"capture drop"}}`))
			return
		}
		rp.ServeHTTP(w, r)
	}))
	defer proxySrv.Close()

	dataDir := t.TempDir()
	geAdminKey := "ge-admin-key-live-06c"
	node := openDurableGameNode(t, dataDir, proxySrv.URL, fc.adminKey, geAdminKey, nil)
	defer func() {
		if node != nil {
			node.close()
		}
	}()

	// Cria sessão e executa os 4 modelos oficiais contra o Financial Core + PG17 reais
	rrSess := geJSON(t, node.srv.Handler(), http.MethodPost, "/v1/sessions", map[string]any{
		"player_id":   "player-live-1",
		"client_seed": "live-client-seed",
	}, nil)
	if rrSess.Code != http.StatusCreated {
		t.Fatalf("create session failed (%d): %s", rrSess.Code, rrSess.Body.String())
	}
	var sessResp struct {
		Session      auth.Session `json:"session"`
		SessionToken string       `json:"session_token"`
	}
	_ = json.Unmarshal(rrSess.Body.Bytes(), &sessResp)

	modelsToRun := []struct {
		id     string
		params map[string]any
		stake  int64
	}{
		{"coinflip", map[string]any{"choice": "CARA"}, 500},
		{"dice", map[string]any{"mode": "EXACT", "target": 3}, 500},
		{"roulette_eu", map[string]any{"mode": "RED"}, 500},
		{"slots_3x1", map[string]any{}, 500},
	}

	var netDelta int64
	var firstSettled engine.RoundRecord
	for i, tc := range modelsToRun {
		rrPlay := geJSON(t, node.srv.Handler(), http.MethodPost, "/v1/rounds", map[string]any{
			"round_id":   "live-r-" + tc.id,
			"session_id": sessResp.Session.SessionID,
			"player_id":  "player-live-1",
			"model_id":   tc.id,
			"stake":      tc.stake,
			"bet_params": tc.params,
		}, map[string]string{"X-Session-Token": sessResp.SessionToken})
		if rrPlay.Code != http.StatusOK {
			t.Fatalf("model %s play failed (%d): %s", tc.id, rrPlay.Code, rrPlay.Body.String())
		}
		var rec engine.RoundRecord
		_ = json.Unmarshal(rrPlay.Body.Bytes(), &rec)
		if rec.State != engine.StateSettled || rec.Outcome == nil {
			t.Fatalf("model %s not settled: %+v", tc.id, rec)
		}
		netDelta += rec.Payout - rec.Stake
		if i == 0 {
			firstSettled = rec
		}
	}

	avail, reserved := fc.getOwnerBalance("player-live-1")
	if avail != 100_000+netDelta || reserved != 0 {
		t.Fatalf("PG17 wallet balance mismatch: avail=%d reserved=%d want=%d", avail, reserved, 100_000+netDelta)
	}

	// 3. Rotate seed + /v1/verify independente
	rrRot := geJSON(t, node.srv.Handler(), http.MethodPost, "/v1/sessions/"+sessResp.Session.SessionID+"/rotate-seed", map[string]any{}, map[string]string{"X-Session-Token": sessResp.SessionToken})
	if rrRot.Code != http.StatusOK {
		t.Fatalf("rotate failed (%d): %s", rrRot.Code, rrRot.Body.String())
	}
	var rot struct {
		RevealedServerSeed string `json:"revealed_server_seed"`
	}
	_ = json.Unmarshal(rrRot.Body.Bytes(), &rot)
	rrVer := geJSON(t, node.srv.Handler(), http.MethodPost, "/v1/verify", map[string]any{
		"server_seed_hex":           rot.RevealedServerSeed,
		"expected_server_seed_hash": firstSettled.ServerSeedHash,
		"client_seed":               firstSettled.ClientSeed,
		"nonce":                     firstSettled.Nonce,
		"model_id":                  firstSettled.ModelID,
		"model_version":             firstSettled.ModelVersion,
		"expected_spec_digest":      firstSettled.ModelSpecDigest,
		"stake":                     firstSettled.Stake,
		"bet_params":                firstSettled.BetParams,
		"expected_outcome":          firstSettled.Outcome,
		"expected_payout":           firstSettled.Payout,
	}, nil)
	var vrep verifier.Report
	_ = json.Unmarshal(rrVer.Body.Bytes(), &vrep)
	if !vrep.Valid {
		t.Fatalf("live verify failed: %+v", vrep)
	}

	// 4. Crash recovery real via proxy falhando no /capture -> restart WAL em disco -> /v1/recovery/run
	failCapture.Store(true)
	rrFail := geJSON(t, node.srv.Handler(), http.MethodPost, "/v1/rounds", map[string]any{
		"round_id":   "live-r-crash",
		"session_id": sessResp.Session.SessionID,
		"player_id":  "player-live-1",
		"model_id":   "coinflip",
		"stake":      1_000,
		"bet_params": map[string]any{"choice": "CARA"},
	}, map[string]string{"X-Session-Token": sessResp.SessionToken})
	if rrFail.Code != http.StatusServiceUnavailable {
		t.Fatalf("expected 503 during capture fault, got %d: %s", rrFail.Code, rrFail.Body.String())
	}
	midRec, _ := node.eng.GetRound("live-r-crash")
	if midRec == nil || midRec.State != engine.StateReconciliationRequired || midRec.Outcome == nil {
		t.Fatalf("expected RECONCILIATION_REQUIRED with outcome, got %+v", midRec)
	}
	savedHash := midRec.OutcomeIntegrityHash
	savedNonce := midRec.Nonce
	savedPayout := midRec.Payout
	savedStake := midRec.Stake

	// Reinicia completamente o nó do Game Engine lendo os WALs em disco
	savedSessions := node.sessions
	node.close()
	failCapture.Store(false)
	node = openDurableGameNode(t, dataDir, proxySrv.URL, fc.adminKey, geAdminKey, savedSessions)

	rrRecov := geJSON(t, node.srv.Handler(), http.MethodPost, "/v1/recovery/run", nil, map[string]string{"X-Admin-Key": geAdminKey})
	if rrRecov.Code != http.StatusOK {
		t.Fatalf("recovery run failed (%d): %s", rrRecov.Code, rrRecov.Body.String())
	}
	var rrep engine.RecoveryReport
	_ = json.Unmarshal(rrRecov.Body.Bytes(), &rrep)
	if rrep.Settled != 1 {
		t.Fatalf("expected 1 settled on recovery, got %+v", rrep)
	}
	afterRec, _ := node.eng.GetRound("live-r-crash")
	if afterRec.State != engine.StateSettled || afterRec.Nonce != savedNonce || afterRec.OutcomeIntegrityHash != savedHash {
		t.Fatalf("outcome/nonce mutated across live recovery: before=%+v after=%+v", midRec, afterRec)
	}
	netDelta += savedPayout - savedStake
	availAfter, resAfter := fc.getOwnerBalance("player-live-1")
	if availAfter != 100_000+netDelta || resAfter != 0 {
		t.Fatalf("post-recovery balance mismatch: avail=%d res=%d want=%d", availAfter, resAfter, 100_000+netDelta)
	}

	// 5. Reconciliação contábil real do Financial Core (PG17)
	recStatus, discCount := fc.runReconciliation()
	if recStatus != "PASSED" || discCount != 0 {
		t.Fatalf("financial core reconciliation not clean: status=%s discrepancies=%d", recStatus, discCount)
	}

	// 6. Benchmark de latência real distribuída (50 rodadas HTTP -> Financial Core -> PG17)
	latencies := make([]time.Duration, 0, 50)
	tBenchStart := time.Now()
	for i := 0; i < 50; i++ {
		t0 := time.Now()
		rr := geJSON(t, node.srv.Handler(), http.MethodPost, "/v1/rounds", map[string]any{
			"round_id":   "live-lat-" + strconv.Itoa(i),
			"session_id": sessResp.Session.SessionID,
			"player_id":  "player-live-1",
			"model_id":   "coinflip",
			"stake":      100,
			"bet_params": map[string]any{"choice": "CARA"},
		}, map[string]string{"X-Session-Token": sessResp.SessionToken})
		if rr.Code != http.StatusOK {
			t.Fatalf("latency loop %d failed (%d): %s", i, rr.Code, rr.Body.String())
		}
		latencies = append(latencies, time.Since(t0))
	}
	totalWall := time.Since(tBenchStart)
	sort.Slice(latencies, func(i, j int) bool { return latencies[i] < latencies[j] })
	p50 := latencies[len(latencies)*50/100]
	p95 := latencies[len(latencies)*95/100]
	p99 := latencies[len(latencies)-1]
	t.Logf("LIVE_FC_PG17_LATENCY count=%d p50=%s p95=%s p99=%s rps=%.2f",
		len(latencies), p50, p95, p99, float64(len(latencies))/totalWall.Seconds())

	// 7. Derrubar Financial Core deve resultar em /readyz 503 e falha explícita sem fallback em memória
	fc.stopFinancialCore()
	rrReady := geJSON(t, node.srv.Handler(), http.MethodGet, "/readyz", nil, nil)
	if rrReady.Code != http.StatusServiceUnavailable {
		t.Fatalf("/readyz with FC down want 503, got %d", rrReady.Code)
	}
	rrDown := geJSON(t, node.srv.Handler(), http.MethodPost, "/v1/rounds", map[string]any{
		"round_id":   "live-r-down",
		"session_id": sessResp.Session.SessionID,
		"player_id":  "player-live-1",
		"model_id":   "coinflip",
		"stake":      100,
		"bet_params": map[string]any{"choice": "CARA"},
	}, map[string]string{"X-Session-Token": sessResp.SessionToken})
	if rrDown.Code != http.StatusServiceUnavailable {
		t.Fatalf("play with FC down want 503 (zero fallback), got %d: %s", rrDown.Code, rrDown.Body.String())
	}
}
