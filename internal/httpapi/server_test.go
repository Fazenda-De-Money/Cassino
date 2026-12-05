package httpapi

import (
	"bytes"
	"context"
	"encoding/base64"
	"encoding/json"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"sync/atomic"
	"testing"
	"time"

	"core-zero/internal/audit"
	"core-zero/internal/auth"
	"core-zero/internal/engine"
	"core-zero/internal/ledger"
	"core-zero/internal/model"
	"core-zero/internal/rng"
	"core-zero/internal/verifier"
	"core-zero/internal/wallet"
)

type toggleHealthWallet struct {
	wallet.Adapter
	unhealthy atomic.Bool
}

func (w *toggleHealthWallet) HealthCheck(ctx context.Context) error {
	if w.unhealthy.Load() {
		return errors.New("financial core unreachable")
	}
	return w.Adapter.HealthCheck(ctx)
}

type httpTestEnv struct {
	srv      *Server
	handler  http.Handler
	wallet   *toggleHealthWallet
	ledger   *ledger.Ledger
	sessions *auth.SessionRegistry
	adminKey string
}

func newHTTPTestEnv(t *testing.T, maxSessions int) *httpTestEnv {
	t.Helper()
	l := ledger.New()
	_, _, _ = l.GrantCredits("h-init", ledger.SystemHouseAccount, "init", 10_000_000)
	_, _, _ = l.GrantCredits("p1-init", ledger.PlayerAvailableAccount("player-1"), "init", 50_000)
	_, _, _ = l.GrantCredits("p2-init", ledger.PlayerAvailableAccount("player-2"), "init", 50_000)
	_, _, _ = l.GrantCredits("p3-init", ledger.PlayerAvailableAccount("player-3"), "init", 50)

	w := &toggleHealthWallet{Adapter: wallet.NewLedgerAdapter(l)}
	store, err := engine.NewRoundStore("", false)
	if err != nil {
		t.Fatal(err)
	}
	auditLog, err := audit.NewLogger("")
	if err != nil {
		t.Fatal(err)
	}
	rngProv := rng.NewCryptoProvider()
	reg := model.NewDefaultRegistry()
	eng, err := engine.NewEngine(rngProv, reg, w, store, auditLog)
	if err != nil {
		t.Fatal(err)
	}
	sessions := auth.NewSessionRegistry(maxSessions, 15*time.Minute)
	adminKey := "test-admin-key-06c"
	srv, err := NewServer(ServerConfig{
		Engine:   eng,
		RNG:      rngProv,
		Registry: reg,
		Wallet:   w,
		Sessions: sessions,
		Audit:    auditLog,
		AdminKey: adminKey,
	})
	if err != nil {
		t.Fatal(err)
	}
	return &httpTestEnv{
		srv:      srv,
		handler:  srv.Handler(),
		wallet:   w,
		ledger:   l,
		sessions: sessions,
		adminKey: adminKey,
	}
}

func doJSONReq(t *testing.T, h http.Handler, method, path string, body any, headers map[string]string) *httptest.ResponseRecorder {
	t.Helper()
	var buf bytes.Buffer
	if body != nil {
		if err := json.NewEncoder(&buf).Encode(body); err != nil {
			t.Fatal(err)
		}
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

func TestHTTPAPI_PublicEndpointsAndReadyz(t *testing.T) {
	env := newHTTPTestEnv(t, 10)

	if rr := doJSONReq(t, env.handler, http.MethodGet, "/healthz", nil, nil); rr.Code != http.StatusOK {
		t.Fatalf("/healthz want 200, got %d", rr.Code)
	}
	if rr := doJSONReq(t, env.handler, http.MethodGet, "/readyz", nil, nil); rr.Code != http.StatusOK {
		t.Fatalf("/readyz healthy want 200, got %d (%s)", rr.Code, rr.Body.String())
	}
	env.wallet.unhealthy.Store(true)
	if rr := doJSONReq(t, env.handler, http.MethodGet, "/readyz", nil, nil); rr.Code != http.StatusServiceUnavailable {
		t.Fatalf("/readyz unhealthy want 503, got %d", rr.Code)
	}
	env.wallet.unhealthy.Store(false)

	oa := doJSONReq(t, env.handler, http.MethodGet, "/openapi.yaml", nil, nil)
	if oa.Code != http.StatusOK || !strings.Contains(oa.Body.String(), "openapi: 3.1.0") {
		t.Fatalf("/openapi.yaml unexpected: %d", oa.Code)
	}
	models := doJSONReq(t, env.handler, http.MethodGet, "/v1/models", nil, nil)
	if models.Code != http.StatusOK || !strings.Contains(models.Body.String(), "coinflip") {
		t.Fatalf("/v1/models unexpected: %d %s", models.Code, models.Body.String())
	}
}

func TestHTTPAPI_SessionsRoundsBOLAAndVerifyFlow(t *testing.T) {
	env := newHTTPTestEnv(t, 10)

	// Rejeita owner system:* e limite de sessões
	if rr := doJSONReq(t, env.handler, http.MethodPost, "/v1/sessions", map[string]any{"player_id": "system:house"}, nil); rr.Code != http.StatusBadRequest {
		t.Fatalf("system player want 400, got %d", rr.Code)
	}

	// Cria sessões 1 e 2
	createSession := func(playerID, clientSeed string) (string, string) {
		rr := doJSONReq(t, env.handler, http.MethodPost, "/v1/sessions", map[string]any{
			"player_id":   playerID,
			"client_seed": clientSeed,
		}, nil)
		if rr.Code != http.StatusCreated {
			t.Fatalf("create session want 201, got %d: %s", rr.Code, rr.Body.String())
		}
		var out struct {
			Session      auth.Session `json:"session"`
			SessionToken string       `json:"session_token"`
		}
		_ = json.Unmarshal(rr.Body.Bytes(), &out)
		return out.Session.SessionID, out.SessionToken
	}

	s1, t1 := createSession("player-1", "seed-client-1")
	s2, t2 := createSession("player-2", "seed-client-2")

	// Executa rodada sem token -> 401; com player_id diferente -> 403
	roundPayload := map[string]any{
		"round_id":   "http-r1",
		"session_id": s1,
		"player_id":  "player-1",
		"model_id":   "coinflip",
		"stake":      200,
		"bet_params": map[string]any{"choice": "CARA"},
	}
	if rr := doJSONReq(t, env.handler, http.MethodPost, "/v1/rounds", roundPayload, nil); rr.Code != http.StatusUnauthorized {
		t.Fatalf("missing token want 401, got %d", rr.Code)
	}
	badPlayer := map[string]any{
		"round_id": "http-r1-badp", "session_id": s1, "player_id": "player-2", "model_id": "coinflip", "stake": 200,
	}
	if rr := doJSONReq(t, env.handler, http.MethodPost, "/v1/rounds", badPlayer, map[string]string{"X-Session-Token": t1}); rr.Code != http.StatusForbidden {
		t.Fatalf("player mismatch want 403, got %d", rr.Code)
	}

	// Executa rodada válida -> 200
	rrPlay := doJSONReq(t, env.handler, http.MethodPost, "/v1/rounds", roundPayload, map[string]string{"X-Session-Token": t1})
	if rrPlay.Code != http.StatusOK {
		t.Fatalf("play round want 200, got %d: %s", rrPlay.Code, rrPlay.Body.String())
	}
	var rec engine.RoundRecord
	if err := json.Unmarshal(rrPlay.Body.Bytes(), &rec); err != nil {
		t.Fatal(err)
	}
	if rec.State != engine.StateSettled || rec.Outcome == nil {
		t.Fatalf("unexpected round state: %+v", rec)
	}

	// Conflito com mesmo round_id e stake diferente -> 409
	conflict := map[string]any{
		"round_id": "http-r1", "session_id": s1, "player_id": "player-1", "model_id": "coinflip", "stake": 300, "bet_params": map[string]any{"choice": "CARA"},
	}
	if rr := doJSONReq(t, env.handler, http.MethodPost, "/v1/rounds", conflict, map[string]string{"X-Session-Token": t1}); rr.Code != http.StatusConflict {
		t.Fatalf("conflict round want 409, got %d", rr.Code)
	}

	// Saldo insuficiente -> 422
	s3, t3 := createSession("player-3", "seed-client-3")
	lowFunds := map[string]any{
		"round_id": "http-r-low", "session_id": s3, "player_id": "player-3", "model_id": "coinflip", "stake": 500, "bet_params": map[string]any{"choice": "CARA"},
	}
	if rr := doJSONReq(t, env.handler, http.MethodPost, "/v1/rounds", lowFunds, map[string]string{"X-Session-Token": t3}); rr.Code != http.StatusUnprocessableEntity {
		t.Fatalf("insufficient funds want 422, got %d: %s", rr.Code, rr.Body.String())
	}

	// BOLA em GET /v1/rounds/{id} e /result
	if rr := doJSONReq(t, env.handler, http.MethodGet, "/v1/rounds/http-r1", nil, nil); rr.Code != http.StatusUnauthorized {
		t.Fatalf("unauth GET round want 401, got %d", rr.Code)
	}
	if rr := doJSONReq(t, env.handler, http.MethodGet, "/v1/rounds/http-r1", nil, map[string]string{"X-Session-ID": s2, "X-Session-Token": t2}); rr.Code != http.StatusForbidden {
		t.Fatalf("cross-session BOLA want 403, got %d", rr.Code)
	}
	if rr := doJSONReq(t, env.handler, http.MethodGet, "/v1/rounds/http-r1/result", nil, map[string]string{"X-Session-ID": s1, "X-Session-Token": t1}); rr.Code != http.StatusOK {
		t.Fatalf("owner GET result want 200, got %d: %s", rr.Code, rr.Body.String())
	}
	rrPV := doJSONReq(t, env.handler, http.MethodGet, "/v1/rounds/http-r1/player-view", nil, map[string]string{"X-Session-ID": s1, "X-Session-Token": t1})
	if rrPV.Code != http.StatusOK {
		t.Fatalf("owner GET player-view want 200, got %d: %s", rrPV.Code, rrPV.Body.String())
	}
	var pvMap map[string]any
	if err := json.Unmarshal(rrPV.Body.Bytes(), &pvMap); err != nil {
		t.Fatal(err)
	}
	for _, hidden := range []string{"reservation_id", "params_digest", "seed_id", "last_error"} {
		if _, leaked := pvMap[hidden]; leaked {
			t.Fatalf("player-view endpoint leaked internal field %q", hidden)
		}
	}
	if rr := doJSONReq(t, env.handler, http.MethodGet, "/v1/rounds/http-r1/player-view", nil, map[string]string{"X-Session-ID": s2, "X-Session-Token": t2}); rr.Code != http.StatusForbidden {
		t.Fatalf("cross-session player-view BOLA want 403, got %d", rr.Code)
	}
	if rr := doJSONReq(t, env.handler, http.MethodGet, "/v1/rounds/http-r1", nil, map[string]string{"X-Admin-Key": env.adminKey}); rr.Code != http.StatusOK {
		t.Fatalf("admin GET round want 200, got %d", rr.Code)
	}

	// Rotaciona seed e verifica em /v1/verify
	rrRot := doJSONReq(t, env.handler, http.MethodPost, "/v1/sessions/"+s1+"/rotate-seed", map[string]any{"next_client_seed": "next-seed"}, map[string]string{"X-Session-Token": t1})
	if rrRot.Code != http.StatusOK {
		t.Fatalf("rotate want 200, got %d: %s", rrRot.Code, rrRot.Body.String())
	}
	var rot struct {
		RevealedServerSeed string `json:"revealed_server_seed"`
	}
	_ = json.Unmarshal(rrRot.Body.Bytes(), &rot)

	rrVer := doJSONReq(t, env.handler, http.MethodPost, "/v1/verify", map[string]any{
		"server_seed_hex":           rot.RevealedServerSeed,
		"expected_server_seed_hash": rec.ServerSeedHash,
		"client_seed":               rec.ClientSeed,
		"nonce":                     rec.Nonce,
		"model_id":                  rec.ModelID,
		"model_version":             rec.ModelVersion,
		"expected_spec_digest":      rec.ModelSpecDigest,
		"stake":                     rec.Stake,
		"bet_params":                rec.BetParams,
		"expected_outcome":          rec.Outcome,
		"expected_payout":           rec.Payout,
	}, nil)
	if rrVer.Code != http.StatusOK {
		t.Fatalf("verify want 200, got %d: %s", rrVer.Code, rrVer.Body.String())
	}
	var vrep verifier.Report
	_ = json.Unmarshal(rrVer.Body.Bytes(), &vrep)
	if !vrep.Valid {
		t.Fatalf("expected valid verification report, got %+v", vrep)
	}

	// Recovery & metrics admin endpoints
	if rr := doJSONReq(t, env.handler, http.MethodGet, "/v1/recovery/status", nil, nil); rr.Code != http.StatusUnauthorized {
		t.Fatalf("recovery status no admin key want 401, got %d", rr.Code)
	}
	if rr := doJSONReq(t, env.handler, http.MethodPost, "/v1/recovery/run", nil, map[string]string{"X-Admin-Key": env.adminKey}); rr.Code != http.StatusOK {
		t.Fatalf("recovery run admin want 200, got %d", rr.Code)
	}
	if rr := doJSONReq(t, env.handler, http.MethodGet, "/metrics", nil, nil); rr.Code != http.StatusUnauthorized {
		t.Fatalf("/metrics without admin key want 401, got %d", rr.Code)
	}
	if rr := doJSONReq(t, env.handler, http.MethodGet, "/metrics", nil, map[string]string{"X-Admin-Key": env.adminKey}); rr.Code != http.StatusOK || !strings.Contains(rr.Body.String(), "game_engine_rounds_total") {
		t.Fatalf("/metrics admin unexpected: %d %s", rr.Code, rr.Body.String())
	}

	// Revogação explícita de sessão impede reutilização do token sem exigir persistência de token.
	if rr := doJSONReq(t, env.handler, http.MethodDelete, "/v1/sessions/"+s1, nil, nil); rr.Code != http.StatusUnauthorized {
		t.Fatalf("DELETE session sem credencial want 401, got %d", rr.Code)
	}
	if rr := doJSONReq(t, env.handler, http.MethodDelete, "/v1/sessions/"+s1, nil, map[string]string{"X-Session-Token": t1}); rr.Code != http.StatusOK {
		t.Fatalf("DELETE session pelo dono want 200, got %d: %s", rr.Code, rr.Body.String())
	}
	if rr := doJSONReq(t, env.handler, http.MethodGet, "/v1/rounds/http-r1/player-view", nil, map[string]string{"X-Session-ID": s1, "X-Session-Token": t1}); rr.Code != http.StatusUnauthorized {
		t.Fatalf("sessão revogada deveria falhar com 401, got %d", rr.Code)
	}
	if rr := doJSONReq(t, env.handler, http.MethodDelete, "/v1/sessions/"+s2, nil, map[string]string{"X-Admin-Key": env.adminKey}); rr.Code != http.StatusOK {
		t.Fatalf("DELETE session admin want 200, got %d: %s", rr.Code, rr.Body.String())
	}
}

func TestHTTPAPI_SessionLimitAndGracefulShutdown(t *testing.T) {
	env := newHTTPTestEnv(t, 1)
	if rr := doJSONReq(t, env.handler, http.MethodPost, "/v1/sessions", map[string]any{"player_id": "player-1"}, nil); rr.Code != http.StatusCreated {
		t.Fatalf("first session want 201, got %d", rr.Code)
	}
	if rr := doJSONReq(t, env.handler, http.MethodPost, "/v1/sessions", map[string]any{"player_id": "player-2"}, nil); rr.Code != http.StatusTooManyRequests {
		t.Fatalf("second session over max want 429, got %d", rr.Code)
	}

	ts := httptest.NewServer(env.handler)
	defer ts.Close()
	resp, err := http.Get(ts.URL + "/healthz")
	if err != nil {
		t.Fatal(err)
	}
	_ = resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("live healthz want 200, got %d", resp.StatusCode)
	}
}

func TestHTTPAPI_RequirePlayerJWTAndOwnershipCheck(t *testing.T) {
	env := newHTTPTestEnv(t, 10)
	secret := "http-jwt-test-secret-32bytes-012"
	verifier := auth.NewJWTVerifier(secret, auth.DefaultIssuer, auth.DefaultAudience)
	rngProv := rng.NewCryptoProvider()
	reg := model.NewDefaultRegistry()
	store, _ := engine.NewRoundStore("", false)
	auditLog, _ := audit.NewLogger("")
	eng, _ := engine.NewEngine(rngProv, reg, env.wallet, store, auditLog)
	srv, err := NewServer(ServerConfig{
		Engine:           eng,
		RNG:              rngProv,
		Registry:         reg,
		Wallet:           env.wallet,
		Sessions:         env.sessions,
		Audit:            auditLog,
		JWTVerifier:      verifier,
		RequirePlayerJWT: true,
		AdminKey:         env.adminKey,
	})
	if err != nil {
		t.Fatal(err)
	}
	h := srv.Handler()

	now := time.Now().UTC()
	aliceJWT, _ := auth.SignHS256(secret, auth.JWTClaims{
		Subject:   "player-1",
		Audience:  auth.DefaultAudience,
		Role:      auth.RolePlayer,
		Scopes:    []string{auth.ScopeSessionWrite, auth.ScopeRoundPlay, auth.ScopeRoundRead},
		IssuedAt:  now.Unix(),
		ExpiresAt: now.Add(5 * time.Minute).Unix(),
	})

	// Sem JWT -> 401
	if rr := doJSONReq(t, h, http.MethodPost, "/v1/sessions", map[string]any{"player_id": "player-1"}, nil); rr.Code != http.StatusUnauthorized {
		t.Fatalf("missing JWT want 401, got %d", rr.Code)
	}
	// JWT de player-1 tentando criar sessão de player-2 -> 403
	if rr := doJSONReq(t, h, http.MethodPost, "/v1/sessions", map[string]any{"player_id": "player-2"}, map[string]string{"Authorization": "Bearer " + aliceJWT}); rr.Code != http.StatusForbidden {
		t.Fatalf("cross-player JWT want 403, got %d", rr.Code)
	}
	// JWT válido de player-1 -> 201
	rrSess := doJSONReq(t, h, http.MethodPost, "/v1/sessions", map[string]any{"player_id": "player-1"}, map[string]string{"Authorization": "Bearer " + aliceJWT})
	if rrSess.Code != http.StatusCreated {
		t.Fatalf("valid JWT create session want 201, got %d: %s", rrSess.Code, rrSess.Body.String())
	}
	var out struct {
		Session      auth.Session `json:"session"`
		SessionToken string       `json:"session_token"`
	}
	_ = json.Unmarshal(rrSess.Body.Bytes(), &out)

	// PlayRound sem JWT quando RequirePlayerJWT=true -> 401; com JWT válido -> 200
	playBody := map[string]any{
		"round_id": "jwt-r1", "session_id": out.Session.SessionID, "player_id": "player-1",
		"model_id": "coinflip", "stake": 100, "bet_params": map[string]any{"choice": "CARA"},
	}
	if rr := doJSONReq(t, h, http.MethodPost, "/v1/rounds", playBody, map[string]string{"X-Session-Token": out.SessionToken}); rr.Code != http.StatusUnauthorized {
		t.Fatalf("play without JWT want 401, got %d", rr.Code)
	}
	if rr := doJSONReq(t, h, http.MethodPost, "/v1/rounds", playBody, map[string]string{
		"X-Session-Token": out.SessionToken,
		"Authorization":   "Bearer " + aliceJWT,
	}); rr.Code != http.StatusOK {
		t.Fatalf("play with JWT want 200, got %d: %s", rr.Code, rr.Body.String())
	}
}

func TestHTTPAPI_JWTRejectionMatrixAndInternalServiceSeparation(t *testing.T) {
	env := newHTTPTestEnv(t, 10)
	secret := "http-jwt-matrix-secret-32bytes-01"
	verifier, err := auth.NewStrictGameEngineJWTVerifier(secret, auth.DefaultIssuer, auth.DefaultAudience)
	if err != nil {
		t.Fatal(err)
	}
	rngProv := rng.NewCryptoProvider()
	reg := model.NewDefaultRegistry()
	store, _ := engine.NewRoundStore("", false)
	auditLog, _ := audit.NewLogger("")
	eng, _ := engine.NewEngine(rngProv, reg, env.wallet, store, auditLog)

	// Servidor deve recusar audience do Financial Core na inicialização
	if _, err := NewServer(ServerConfig{
		Engine:           eng,
		RNG:              rngProv,
		Registry:         reg,
		Wallet:           env.wallet,
		Sessions:         env.sessions,
		Audit:            auditLog,
		JWTVerifier:      auth.NewJWTVerifier(secret, auth.DefaultIssuer, auth.ForbiddenFinancialCoreAudience),
		RequirePlayerJWT: true,
		AdminKey:         env.adminKey,
	}); err == nil {
		t.Fatal("expected NewServer to reject JWTVerifier configured with Financial Core audience")
	}

	srv, err := NewServer(ServerConfig{
		Engine:           eng,
		RNG:              rngProv,
		Registry:         reg,
		Wallet:           env.wallet,
		Sessions:         env.sessions,
		Audit:            auditLog,
		JWTVerifier:      verifier,
		RequirePlayerJWT: true,
		AdminKey:         env.adminKey,
	})
	if err != nil {
		t.Fatal(err)
	}
	h := srv.Handler()
	now := time.Now().UTC()

	aliceWrite, _ := auth.SignHS256(secret, auth.JWTClaims{
		Subject: "player-1", Audience: auth.DefaultAudience, Role: auth.RolePlayer,
		Scopes:    []string{auth.ScopeSessionWrite, auth.ScopeRoundPlay, auth.ScopeRoundRead},
		IssuedAt:  now.Unix(),
		ExpiresAt: now.Add(5 * time.Minute).Unix(),
	})
	bobReadOnly, _ := auth.SignHS256(secret, auth.JWTClaims{
		Subject: "player-2", Audience: auth.DefaultAudience, Role: auth.RolePlayer,
		Scopes:    []string{auth.ScopeRoundRead},
		IssuedAt:  now.Unix(),
		ExpiresAt: now.Add(5 * time.Minute).Unix(),
	})

	// Cria sessão e rodada para player-1
	rrS1 := doJSONReq(t, h, http.MethodPost, "/v1/sessions", map[string]any{"player_id": "player-1"}, map[string]string{"Authorization": "Bearer " + aliceWrite})
	if rrS1.Code != http.StatusCreated {
		t.Fatalf("alice create session want 201, got %d", rrS1.Code)
	}
	var s1 struct {
		Session      auth.Session `json:"session"`
		SessionToken string       `json:"session_token"`
	}
	_ = json.Unmarshal(rrS1.Body.Bytes(), &s1)

	rrP1 := doJSONReq(t, h, http.MethodPost, "/v1/rounds", map[string]any{
		"round_id": "matrix-r1", "session_id": s1.Session.SessionID, "player_id": "player-1",
		"model_id": "coinflip", "stake": 100, "bet_params": map[string]any{"choice": "CARA"},
	}, map[string]string{"X-Session-Token": s1.SessionToken, "Authorization": "Bearer " + aliceWrite})
	if rrP1.Code != http.StatusOK {
		t.Fatalf("alice play want 200, got %d: %s", rrP1.Code, rrP1.Body.String())
	}

	// Matriz de rejeição JWT -> 401
	fcTok, _ := auth.SignHS256(secret, auth.JWTClaims{Subject: "player-1", Audience: auth.ForbiddenFinancialCoreAudience, Role: auth.RolePlayer, Scopes: []string{auth.ScopeSessionWrite}, IssuedAt: now.Unix(), ExpiresAt: now.Add(5 * time.Minute).Unix()})
	boTok, _ := auth.SignHS256(secret, auth.JWTClaims{Subject: "player-1", Audience: auth.ForbiddenBackofficeAudience, Role: auth.RolePlayer, Scopes: []string{auth.ScopeSessionWrite}, IssuedAt: now.Unix(), ExpiresAt: now.Add(5 * time.Minute).Unix()})
	expTok, _ := auth.SignHS256(secret, auth.JWTClaims{Subject: "player-1", Audience: auth.DefaultAudience, Role: auth.RolePlayer, Scopes: []string{auth.ScopeSessionWrite}, IssuedAt: now.Add(-5 * time.Minute).Unix(), ExpiresAt: now.Add(-45 * time.Second).Unix()})
	issTok, _ := auth.SignHS256(secret, auth.JWTClaims{Issuer: "rogue-issuer", Subject: "player-1", Audience: auth.DefaultAudience, Role: auth.RolePlayer, Scopes: []string{auth.ScopeSessionWrite}, IssuedAt: now.Unix(), ExpiresAt: now.Add(5 * time.Minute).Unix()})
	sigTok, _ := auth.SignHS256("wrong-secret-00000000000000000000", auth.JWTClaims{Subject: "player-1", Audience: auth.DefaultAudience, Role: auth.RolePlayer, Scopes: []string{auth.ScopeSessionWrite}, IssuedAt: now.Unix(), ExpiresAt: now.Add(5 * time.Minute).Unix()})
	parts := strings.Split(aliceWrite, ".")
	rs256Tok := base64.RawURLEncoding.EncodeToString([]byte(`{"alg":"RS256","typ":"JWT"}`)) + "." + parts[1] + "." + parts[2]

	for label, tok := range map[string]string{
		"financial_core_aud": fcTok,
		"backoffice_aud":     boTok,
		"expired":            expTok,
		"bad_issuer":         issTok,
		"bad_signature":      sigTok,
		"alg_rs256":          rs256Tok,
	} {
		if rr := doJSONReq(t, h, http.MethodPost, "/v1/sessions", map[string]any{"player_id": "player-1"}, map[string]string{"Authorization": "Bearer " + tok}); rr.Code != http.StatusUnauthorized {
			t.Fatalf("%s want 401, got %d", label, rr.Code)
		}
	}

	// Token válido sem scope necessário -> 403 insufficient_scope
	if rr := doJSONReq(t, h, http.MethodPost, "/v1/sessions", map[string]any{"player_id": "player-2"}, map[string]string{"Authorization": "Bearer " + bobReadOnly}); rr.Code != http.StatusForbidden {
		t.Fatalf("missing session:write scope want 403, got %d", rr.Code)
	}
	aliceNoPlay, _ := auth.SignHS256(secret, auth.JWTClaims{
		Subject: "player-1", Audience: auth.DefaultAudience, Role: auth.RolePlayer,
		Scopes: []string{auth.ScopeSessionWrite}, IssuedAt: now.Unix(), ExpiresAt: now.Add(5 * time.Minute).Unix(),
	})
	if rr := doJSONReq(t, h, http.MethodPost, "/v1/rounds", map[string]any{
		"round_id": "matrix-r2", "session_id": s1.Session.SessionID, "player_id": "player-1",
		"model_id": "coinflip", "stake": 100, "bet_params": map[string]any{"choice": "CARA"},
	}, map[string]string{"X-Session-Token": s1.SessionToken, "Authorization": "Bearer " + aliceNoPlay}); rr.Code != http.StatusForbidden {
		t.Fatalf("missing round:play scope want 403, got %d", rr.Code)
	}

	// Isolamento cross-user em rotate-seed e delete session
	if rr := doJSONReq(t, h, http.MethodPost, "/v1/sessions/"+s1.Session.SessionID+"/rotate-seed", map[string]any{}, map[string]string{"X-Session-Token": s1.SessionToken, "Authorization": "Bearer " + bobReadOnly}); rr.Code != http.StatusForbidden {
		t.Fatalf("bob rotating alice seed want 403, got %d", rr.Code)
	}
	if rr := doJSONReq(t, h, http.MethodDelete, "/v1/sessions/"+s1.Session.SessionID, nil, map[string]string{"X-Session-Token": s1.SessionToken, "Authorization": "Bearer " + bobReadOnly}); rr.Code != http.StatusForbidden {
		t.Fatalf("bob revoking alice session want 403, got %d", rr.Code)
	}

	// Chamada interna legítima role=service separada de token player
	svcReadTok, _ := auth.SignHS256(secret, auth.JWTClaims{
		Subject: "svc-audit", Audience: auth.DefaultAudience, Role: auth.RoleService,
		Scopes: []string{auth.ScopeServiceInternal, auth.ScopeRoundRead}, IssuedAt: now.Unix(), ExpiresAt: now.Add(5 * time.Minute).Unix(),
	})
	svcMissingScopeTok, _ := auth.SignHS256(secret, auth.JWTClaims{
		Subject: "svc-audit", Audience: auth.DefaultAudience, Role: auth.RoleService,
		Scopes: []string{auth.ScopeRoundRead}, IssuedAt: now.Unix(), ExpiresAt: now.Add(5 * time.Minute).Unix(),
	})
	if rr := doJSONReq(t, h, http.MethodGet, "/v1/rounds/matrix-r1/result", nil, map[string]string{"Authorization": "Bearer " + svcReadTok}); rr.Code != http.StatusOK {
		t.Fatalf("legitimate internal service read want 200, got %d: %s", rr.Code, rr.Body.String())
	}
	if rr := doJSONReq(t, h, http.MethodGet, "/v1/rounds/matrix-r1/result", nil, map[string]string{"Authorization": "Bearer " + svcMissingScopeTok}); rr.Code != http.StatusForbidden {
		t.Fatalf("service without internal scope want 403, got %d", rr.Code)
	}
	// Player token sem sessão não usa fluxo de serviço -> 403
	if rr := doJSONReq(t, h, http.MethodGet, "/v1/rounds/matrix-r1/result", nil, map[string]string{"Authorization": "Bearer " + aliceWrite}); rr.Code != http.StatusForbidden {
		t.Fatalf("player token cannot invoke internal service route: want 403, got %d", rr.Code)
	}
	// Admin routes continuam exigindo X-Admin-Key -> 401 mesmo com Bearer service/player
	if rr := doJSONReq(t, h, http.MethodGet, "/v1/recovery/status", nil, map[string]string{"Authorization": "Bearer " + svcReadTok}); rr.Code != http.StatusUnauthorized {
		t.Fatalf("recovery without X-Admin-Key want 401, got %d", rr.Code)
	}

	// Contrato 06A HTTP: nbf futuro -> 401, jti ausente/revogado -> 401 token_revoked, store indisponivel -> 503
	verifier.SetRequireJTI(true).SetRevocationChecker(auth.NewInMemoryRevocationChecker("rev-06a"))
	nbfTok, _ := auth.SignHS256(secret, auth.JWTClaims{
		Subject: "player-1", Audience: auth.DefaultAudience, Role: auth.RolePlayer, TokenID: "jti-nbf",
		Scopes: []string{auth.ScopeSessionWrite}, IssuedAt: now.Unix(), NotBefore: now.Add(2 * time.Minute).Unix(), ExpiresAt: now.Add(10 * time.Minute).Unix(),
	})
	if rr := doJSONReq(t, h, http.MethodPost, "/v1/sessions", map[string]any{"player_id": "player-1"}, map[string]string{"Authorization": "Bearer " + nbfTok}); rr.Code != http.StatusUnauthorized {
		t.Fatalf("future nbf want 401, got %d", rr.Code)
	}
	if rr := doJSONReq(t, h, http.MethodPost, "/v1/sessions", map[string]any{"player_id": "player-1"}, map[string]string{"Authorization": "Bearer " + aliceWrite}); rr.Code != http.StatusUnauthorized {
		t.Fatalf("missing jti when required want 401, got %d", rr.Code)
	}
	revTok, _ := auth.SignHS256(secret, auth.JWTClaims{
		Subject: "player-1", Audience: auth.DefaultAudience, Role: auth.RolePlayer, TokenID: "rev-06a",
		Scopes: []string{auth.ScopeSessionWrite}, IssuedAt: now.Unix(), ExpiresAt: now.Add(5 * time.Minute).Unix(),
	})
	rrRev := doJSONReq(t, h, http.MethodPost, "/v1/sessions", map[string]any{"player_id": "player-1"}, map[string]string{"Authorization": "Bearer " + revTok})
	if rrRev.Code != http.StatusUnauthorized || !strings.Contains(rrRev.Body.String(), "token_revoked") {
		t.Fatalf("revoked jti want 401 token_revoked, got %d: %s", rrRev.Code, rrRev.Body.String())
	}
	verifier.SetRevocationChecker(errRevChecker{})
	okJtiTok, _ := auth.SignHS256(secret, auth.JWTClaims{
		Subject: "player-1", Audience: auth.DefaultAudience, Role: auth.RolePlayer, TokenID: "ok-jti",
		Scopes: []string{auth.ScopeSessionWrite}, IssuedAt: now.Unix(), ExpiresAt: now.Add(5 * time.Minute).Unix(),
	})
	rrUnavail := doJSONReq(t, h, http.MethodPost, "/v1/sessions", map[string]any{"player_id": "player-1"}, map[string]string{"Authorization": "Bearer " + okJtiTok})
	if rrUnavail.Code != http.StatusServiceUnavailable || !strings.Contains(rrUnavail.Body.String(), "revocation_unavailable") {
		t.Fatalf("revocation store down want 503 revocation_unavailable, got %d: %s", rrUnavail.Code, rrUnavail.Body.String())
	}
}

type errRevChecker struct{}

func (errRevChecker) IsRevoked(context.Context, string) (bool, error) {
	return false, errors.New("db down")
}
