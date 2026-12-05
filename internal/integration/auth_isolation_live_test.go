package integration_test

import (
	"bytes"
	"encoding/base64"
	"encoding/json"
	"net/http"
	"net/http/httptest"
	"net/http/httputil"
	"net/url"
	"path/filepath"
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
	"core-zero/internal/wallet"
)

func TestIntegration_ServiceAuthHS256TwoUsersAndPG17(t *testing.T) {
	fc := startEphemeralFinancialCore(t)
	_ = fc.createWalletAndGrant("player-alice", 50_000)
	_ = fc.createWalletAndGrant("player-bob", 50_000)

	targetURL, _ := url.Parse(fc.fcURL)
	rp := httputil.NewSingleHostReverseProxy(targetURL)
	var failCapture atomic.Bool
	proxySrv := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		if failCapture.Load() && r.Method == http.MethodPost && strings.Contains(r.URL.Path, "/capture") {
			w.WriteHeader(http.StatusServiceUnavailable)
			_, _ = w.Write([]byte(`{"code":"unavailable","error":"injected capture fault"}`))
			return
		}
		rp.ServeHTTP(w, r)
	}))
	defer proxySrv.Close()

	dataDir := t.TempDir()
	encKey := bytes.Repeat([]byte{0x7a}, 32)
	seedWAL, seedEv, err := rng.OpenSeedWALStoreWithOptions(filepath.Join(dataDir, "seeds.wal.jsonl"), rng.SeedWALOptions{
		SyncWAL:       true,
		EncryptionKey: encKey,
	})
	if err != nil {
		t.Fatal(err)
	}
	defer seedWAL.Close()
	rngProv, err := rng.NewCryptoProviderWithStore(seedWAL, seedEv)
	if err != nil {
		t.Fatal(err)
	}
	store, err := engine.NewRoundStore(filepath.Join(dataDir, "rounds.wal.jsonl"), true)
	if err != nil {
		t.Fatal(err)
	}
	defer store.Close()
	auditLog, err := audit.NewLogger(filepath.Join(dataDir, "audit.jsonl"))
	if err != nil {
		t.Fatal(err)
	}
	defer auditLog.Close()

	// Separação de credenciais: APIKey=clientKey (serviço sem privilégio house) + PayoutAPIKey=adminKey (exclusiva para system:house)
	walAdapter, err := wallet.BuildRuntimeAdapter(wallet.ModeFinancialCore, wallet.Mission01Config{
		BaseURL:       proxySrv.URL,
		APIKey:        fc.clientKey,
		PayoutAPIKey:  fc.adminKey,
		Currency:      "FCRED",
		HouseOwnerID:  "system:house",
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
	sessions := auth.NewSessionRegistry(100, 15*time.Minute)
	geAdminKey := "ge-admin-07b-jwt"
	geTokenSecret := "ge-hs256-isolated-secret-06b-32b"
	geVerifier, err := auth.NewStrictGameEngineJWTVerifier(geTokenSecret, auth.DefaultIssuer, auth.DefaultAudience)
	if err != nil {
		t.Fatal(err)
	}
	revStore := auth.NewInMemoryRevocationChecker("revoked-live-jti")
	geVerifier.SetRequireJTI(true).SetRevocationChecker(revStore)
	srv, err := httpapi.NewServer(httpapi.ServerConfig{
		Engine:           eng,
		RNG:              rngProv,
		Registry:         reg,
		Wallet:           walAdapter,
		Sessions:         sessions,
		Audit:            auditLog,
		Metrics:          observability.NewMetrics(),
		JWTVerifier:      geVerifier,
		RequirePlayerJWT: true,
		AdminKey:         geAdminKey,
	})
	if err != nil {
		t.Fatal(err)
	}
	h := srv.Handler()

	now := time.Now().UTC()
	playerScopes := []string{auth.ScopeSessionWrite, auth.ScopeRoundPlay, auth.ScopeRoundRead}
	aliceJWT, _ := auth.SignHS256(geTokenSecret, auth.JWTClaims{
		Subject: "player-alice", Audience: auth.DefaultAudience, Role: auth.RolePlayer, TokenID: "jti-alice-live", Scopes: playerScopes, IssuedAt: now.Unix(), ExpiresAt: now.Add(5 * time.Minute).Unix(),
	})
	bobJWT, _ := auth.SignHS256(geTokenSecret, auth.JWTClaims{
		Subject: "player-bob", Audience: auth.DefaultAudience, Role: auth.RolePlayer, TokenID: "jti-bob-live", Scopes: playerScopes, IssuedAt: now.Unix(), ExpiresAt: now.Add(5 * time.Minute).Unix(),
	})
	badIssuerJWT, _ := auth.SignHS256(geTokenSecret, auth.JWTClaims{
		Issuer: "rogue-issuer", Subject: "player-alice", Audience: auth.DefaultAudience, Role: auth.RolePlayer, TokenID: "jti-iss", Scopes: playerScopes, IssuedAt: now.Unix(), ExpiresAt: now.Add(5 * time.Minute).Unix(),
	})
	futureNbfJWT, _ := auth.SignHS256(geTokenSecret, auth.JWTClaims{
		Subject: "player-alice", Audience: auth.DefaultAudience, Role: auth.RolePlayer, TokenID: "jti-nbf", Scopes: playerScopes, IssuedAt: now.Unix(), NotBefore: now.Add(2 * time.Minute).Unix(), ExpiresAt: now.Add(10 * time.Minute).Unix(),
	})
	revokedLiveJWT, _ := auth.SignHS256(geTokenSecret, auth.JWTClaims{
		Subject: "player-alice", Audience: auth.DefaultAudience, Role: auth.RolePlayer, TokenID: "revoked-live-jti", Scopes: playerScopes, IssuedAt: now.Unix(), ExpiresAt: now.Add(5 * time.Minute).Unix(),
	})
	expiredJWT, _ := auth.SignHS256(geTokenSecret, auth.JWTClaims{
		Subject: "player-alice", Audience: auth.DefaultAudience, Role: auth.RolePlayer, Scopes: playerScopes, IssuedAt: now.Add(-10 * time.Minute).Unix(), ExpiresAt: now.Add(-2 * time.Minute).Unix(),
	})
	fcAudienceJWT, _ := auth.SignHS256(geTokenSecret, auth.JWTClaims{
		Subject: "player-alice", Audience: auth.ForbiddenFinancialCoreAudience, Role: auth.RolePlayer, Scopes: playerScopes, IssuedAt: now.Unix(), ExpiresAt: now.Add(5 * time.Minute).Unix(),
	})
	backofficeJWT, _ := auth.SignHS256(geTokenSecret, auth.JWTClaims{
		Subject: "player-alice", Audience: auth.ForbiddenBackofficeAudience, Role: auth.RolePlayer, Scopes: playerScopes, IssuedAt: now.Unix(), ExpiresAt: now.Add(5 * time.Minute).Unix(),
	})
	fcSignedWithFCSecret, _ := auth.SignHS256(fc.tokenSecret, auth.JWTClaims{
		Subject: "player-alice", Audience: auth.ForbiddenFinancialCoreAudience, Role: auth.RolePlayer, IssuedAt: now.Unix(), ExpiresAt: now.Add(5 * time.Minute).Unix(),
	})
	parts := strings.Split(aliceJWT, ".")
	algNoneJWT := base64.RawURLEncoding.EncodeToString([]byte(`{"alg":"none","typ":"JWT"}`)) + "." + parts[1] + "." + parts[2]

	// 1. Tokens inválidos ou de audience cruzada -> 401 no Game Engine
	for name, badTok := range map[string]string{
		"expired":         expiredJWT,
		"fc_aud":          fcAudienceJWT,
		"backoffice_aud":  backofficeJWT,
		"fc_signed_token": fcSignedWithFCSecret,
		"alg_none":        algNoneJWT,
		"bad_issuer":      badIssuerJWT,
		"future_nbf":      futureNbfJWT,
		"revoked_jti":     revokedLiveJWT,
	} {
		if rr := geJSON(t, h, http.MethodPost, "/v1/sessions", map[string]any{"player_id": "player-alice"}, map[string]string{"Authorization": "Bearer " + badTok}); rr.Code != http.StatusUnauthorized {
			t.Fatalf("%s JWT want 401, got %d", name, rr.Code)
		}
	}

	// 2. Isolamento de audience no sentido inverso: token do Game Engine rejeitado pelo Financial Core (401),
	//    e token do Financial Core da Alice bloqueado de ler carteira do Bob (403)
	reqGEOnFC, _ := http.NewRequest(http.MethodGet, fc.fcURL+"/v1/owners/player-alice/wallet?currency=FCRED", nil)
	reqGEOnFC.Header.Set("Authorization", "Bearer "+aliceJWT)
	respGEOnFC, err := fc.httpCli.Do(reqGEOnFC)
	if err != nil {
		t.Fatal(err)
	}
	_ = respGEOnFC.Body.Close()
	if respGEOnFC.StatusCode != http.StatusUnauthorized {
		t.Fatalf("Game Engine JWT used directly on Financial Core want 401, got %d", respGEOnFC.StatusCode)
	}

	aliceFCJWT, _ := auth.SignHS256(fc.tokenSecret, auth.JWTClaims{
		Subject: "player-alice", Audience: auth.ForbiddenFinancialCoreAudience, Role: auth.RolePlayer, IssuedAt: now.Unix(), ExpiresAt: now.Add(5 * time.Minute).Unix(),
	})
	reqDirect, _ := http.NewRequest(http.MethodGet, fc.fcURL+"/v1/owners/player-bob/wallet?currency=FCRED", nil)
	reqDirect.Header.Set("Authorization", "Bearer "+aliceFCJWT)
	respDirect, err := fc.httpCli.Do(reqDirect)
	if err != nil {
		t.Fatal(err)
	}
	_ = respDirect.Body.Close()
	if respDirect.StatusCode != http.StatusForbidden {
		t.Fatalf("alice FC JWT reading bob wallet directly on FC want 403, got %d", respDirect.StatusCode)
	}

	// 3. Alice e Bob criam sessões e executam rodadas independentes com propagação JWT HS256
	createFor := func(playerID, jwt string) (string, string) {
		rr := geJSON(t, h, http.MethodPost, "/v1/sessions", map[string]any{"player_id": playerID}, map[string]string{"Authorization": "Bearer " + jwt})
		if rr.Code != http.StatusCreated {
			t.Fatalf("create session %s want 201, got %d: %s", playerID, rr.Code, rr.Body.String())
		}
		var resp struct {
			Session      auth.Session `json:"session"`
			SessionToken string       `json:"session_token"`
		}
		_ = json.Unmarshal(rr.Body.Bytes(), &resp)
		return resp.Session.SessionID, resp.SessionToken
	}
	sAlice, tAlice := createFor("player-alice", aliceJWT)
	sBob, tBob := createFor("player-bob", bobJWT)

	// Cross-user: JWT da Alice usando sessão do Bob -> 403
	if rr := geJSON(t, h, http.MethodPost, "/v1/rounds", map[string]any{
		"round_id": "cross-u-1", "session_id": sBob, "player_id": "player-bob",
		"model_id": "coinflip", "stake": 100, "bet_params": map[string]any{"choice": "CARA"},
	}, map[string]string{"X-Session-Token": tBob, "Authorization": "Bearer " + aliceJWT}); rr.Code != http.StatusForbidden {
		t.Fatalf("alice JWT playing on bob session want 403, got %d", rr.Code)
	}

	playFor := func(roundID, sID, tok, playerID, jwt string) engine.RoundRecord {
		rr := geJSON(t, h, http.MethodPost, "/v1/rounds", map[string]any{
			"round_id": roundID, "session_id": sID, "player_id": playerID,
			"model_id": "coinflip", "stake": 500, "bet_params": map[string]any{"choice": "CARA"},
		}, map[string]string{"X-Session-Token": tok, "Authorization": "Bearer " + jwt})
		if rr.Code != http.StatusOK {
			t.Fatalf("play %s failed (%d): %s", roundID, rr.Code, rr.Body.String())
		}
		var rec engine.RoundRecord
		_ = json.Unmarshal(rr.Body.Bytes(), &rec)
		return rec
	}

	rAlice := playFor("alice-r1", sAlice, tAlice, "player-alice", aliceJWT)
	rBob := playFor("bob-r1", sBob, tBob, "player-bob", bobJWT)

	// Bob tentando ler rodada da Alice -> 403
	if rr := geJSON(t, h, http.MethodGet, "/v1/rounds/alice-r1", nil, map[string]string{
		"X-Session-ID": sBob, "X-Session-Token": tBob, "Authorization": "Bearer " + bobJWT,
	}); rr.Code != http.StatusForbidden {
		t.Fatalf("bob reading alice round want 403, got %d", rr.Code)
	}

	// 4. Recovery funciona via service+payout credentials após captura falhar no proxy
	failCapture.Store(true)
	rrCrash := geJSON(t, h, http.MethodPost, "/v1/rounds", map[string]any{
		"round_id": "alice-r-rec", "session_id": sAlice, "player_id": "player-alice",
		"model_id": "coinflip", "stake": 300, "bet_params": map[string]any{"choice": "CARA"},
	}, map[string]string{"X-Session-Token": tAlice, "Authorization": "Bearer " + aliceJWT})
	if rrCrash.Code != http.StatusServiceUnavailable {
		t.Fatalf("crash capture want 503, got %d", rrCrash.Code)
	}
	crashRec, _ := eng.GetRound("alice-r-rec")

	failCapture.Store(false)
	rrRecov := geJSON(t, h, http.MethodPost, "/v1/recovery/run", nil, map[string]string{"X-Admin-Key": geAdminKey})
	if rrRecov.Code != http.StatusOK {
		t.Fatalf("recovery want 200, got %d: %s", rrRecov.Code, rrRecov.Body.String())
	}
	var recovRep engine.RecoveryReport
	_ = json.Unmarshal(rrRecov.Body.Bytes(), &recovRep)
	if recovRep.Settled != 1 {
		t.Fatalf("expected 1 settled in recovery, got %+v", recovRep)
	}

	// Confirma saldos no PG17 e reconciliação PASSED sem discrepâncias
	availA, resA := fc.getOwnerBalance("player-alice")
	availB, resB := fc.getOwnerBalance("player-bob")
	wantA := 50_000 + (rAlice.Payout - rAlice.Stake) + (crashRec.Payout - crashRec.Stake)
	wantB := 50_000 + (rBob.Payout - rBob.Stake)
	if availA != wantA || resA != 0 || availB != wantB || resB != 0 {
		t.Fatalf("PG17 balances mismatch: alice=(%d,%d want %d) bob=(%d,%d want %d)", availA, resA, wantA, availB, resB, wantB)
	}
	st, disc := fc.runReconciliation()
	if st != "PASSED" || disc != 0 {
		t.Fatalf("reconciliation failed: status=%s disc=%d", st, disc)
	}
}
