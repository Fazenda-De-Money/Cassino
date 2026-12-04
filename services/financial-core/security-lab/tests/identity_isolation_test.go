package securitylab_test

import (
	"bytes"
	"context"
	"encoding/json"
	"io"
	"net"
	"net/http"
	"net/http/cookiejar"
	"net/http/httptest"
	"net/url"
	"strings"
	"sync"
	"testing"
	"time"

	iso "github.com/core-zero/financial-core/security-lab/identity-isolation"
)

func newLoopbackJarClient(t *testing.T) (*http.Client, http.CookieJar) {
	t.Helper()
	jar, err := cookiejar.New(nil)
	if err != nil {
		t.Fatalf("cookiejar: %v", err)
	}
	dialer := &net.Dialer{Timeout: 3 * time.Second}
	tr := &http.Transport{
		DialContext: func(ctx context.Context, _, addr string) (net.Conn, error) {
			return dialer.DialContext(ctx, "tcp4", addr)
		},
	}
	return &http.Client{Jar: jar, Transport: tr, Timeout: 5 * time.Second}, jar
}

func doJSONReq(t *testing.T, client *http.Client, method, targetURL, origin, csrf, bearer string, body any) (*http.Response, []byte) {
	t.Helper()
	var rdr io.Reader
	if body != nil {
		b, _ := json.Marshal(body)
		rdr = bytes.NewReader(b)
	}
	req, err := http.NewRequest(method, targetURL, rdr)
	if err != nil {
		t.Fatalf("new request: %v", err)
	}
	req.Header.Set("Content-Type", "application/json")
	if origin != "" {
		req.Header.Set("Origin", origin)
	}
	if csrf != "" {
		req.Header.Set("X-CSRF-Token", csrf)
	}
	if bearer != "" {
		req.Header.Set("Authorization", "Bearer "+bearer)
	}
	resp, err := client.Do(req)
	if err != nil {
		t.Fatalf("%s %s failed: %v", method, targetURL, err)
	}
	defer resp.Body.Close()
	raw, _ := io.ReadAll(resp.Body)
	return resp, raw
}

func TestHostIsolationVsPortCookieSharing(t *testing.T) {
	var clkMu sync.Mutex
	now := time.Now().UTC()
	nowFn := func() time.Time { clkMu.Lock(); defer clkMu.Unlock(); return now }

	accounts := []iso.SyntheticAccount{
		{UserID: "player_a", Role: "PLAYER", Scopes: []string{"player:self:read", "player:self:write"}},
		{UserID: "access_admin_01", Role: "ACCESS_ADMIN", IsAdmin: true, MFAEnabled: true, ExpectedMFACode: "654321", Scopes: []string{"admin:audit:read", "admin:roles:manage"}},
	}

	// Listeners em tcp4 com porta dinâmica antes de registrar AllowedOrigin exata
	pLn, err := net.Listen("tcp4", "127.0.0.1:0")
	if err != nil {
		t.Fatalf("listen pLn: %v", err)
	}
	aLn, err := net.Listen("tcp4", "127.0.0.1:0")
	if err != nil {
		t.Fatalf("listen aLn: %v", err)
	}
	_, pP, _ := net.SplitHostPort(pLn.Addr().String())
	_, aP, _ := net.SplitHostPort(aLn.Addr().String())
	playerOrigin := "http://player.localhost:" + pP
	adminOrigin := "http://admin.localhost:" + aP

	pGw := iso.NewGateway(iso.GatewayConfig{
		Host: "player.localhost", AllowedOrigin: playerOrigin, Issuer: "core-zero-pam-player", Audience: "core-zero-player-bff",
		CookiePrefix: "cz_player", SameSite: http.SameSiteLaxMode, SigningKey: []byte("lab-player-hmac-key-05b-32bytes!"),
		RateLimitMax: 15, RateLimitWindow: time.Minute, NowFn: nowFn,
	}, accounts)
	aGw := iso.NewGateway(iso.GatewayConfig{
		Host: "admin.localhost", AllowedOrigin: adminOrigin, Issuer: "core-zero-pam-admin", Audience: "core-zero-admin-api",
		CookiePrefix: "cz_admin", SameSite: http.SameSiteStrictMode, SigningKey: []byte("lab-admin-hmac-key-05b-32bytes!!"),
		RequireMFA: true, StepUpWindow: 5 * time.Minute, RateLimitMax: 4, RateLimitWindow: time.Minute, NowFn: nowFn,
	}, accounts)
	pSrv := &httptest.Server{Listener: pLn, Config: &http.Server{Handler: pGw.Handler()}}
	aSrv := &httptest.Server{Listener: aLn, Config: &http.Server{Handler: aGw.Handler()}}
	pSrv.Start()
	aSrv.Start()
	defer pSrv.Close()
	defer aSrv.Close()

	// 1. Prova RFC 6265: em 127.0.0.1:<porta1>, cookie é enviado para 127.0.0.1:<porta2> (portas não isolam cookies)
	portJarClient, portJar := newLoopbackJarClient(t)
	u1, _ := url.Parse("http://127.0.0.1:" + pP + "/")
	u2, _ := url.Parse("http://127.0.0.1:" + aP + "/")
	portJar.SetCookies(u1, []*http.Cookie{{Name: "shared_test", Value: "v1", Path: "/"}})
	if len(portJar.Cookies(u2)) != 1 {
		t.Fatalf("expected RFC 6265 port cookie sharing on same host 127.0.0.1, got %v", portJar.Cookies(u2))
	}
	_ = portJarClient

	// 2. Login player_a em player.localhost -> cookie jar NAO envia para admin.localhost
	client, jar := newLoopbackJarClient(t)
	resp, raw := doJSONReq(t, client, http.MethodPost, playerOrigin+"/api/login", playerOrigin, "", "", map[string]string{"user_id": "player_a"})
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("player login failed: %d %s", resp.StatusCode, string(raw))
	}
	var loginRes struct {
		CSRFToken string `json:"csrf_token"`
	}
	_ = json.Unmarshal(raw, &loginRes)

	pURL, _ := url.Parse(playerOrigin)
	aURL, _ := url.Parse(adminOrigin)
	if len(jar.Cookies(pURL)) != 2 || len(jar.Cookies(aURL)) != 0 {
		t.Fatalf("cookie isolation violated: player=%d admin=%d", len(jar.Cookies(pURL)), len(jar.Cookies(aURL)))
	}
	var playerSID string
	for _, c := range jar.Cookies(pURL) {
		if c.Name == "cz_player_sid" {
			playerSID = c.Value
		}
	}

	// 3. Player tentando acessar admin.localhost (cookie jar vazio ou bearer de player) -> 401/403
	rDeny1, _ := doJSONReq(t, client, http.MethodGet, adminOrigin+"/api/admin/audit", adminOrigin, "", "", nil)
	if rDeny1.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected 401 on admin without admin cookie, got %d", rDeny1.StatusCode)
	}
	rDeny2, _ := doJSONReq(t, client, http.MethodGet, adminOrigin+"/api/admin/audit", adminOrigin, "", playerSID, nil)
	if rDeny2.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected 401 reusing player bearer on admin, got %d", rDeny2.StatusCode)
	}
	rDeny3, _ := doJSONReq(t, client, http.MethodPost, adminOrigin+"/api/login", adminOrigin, "", "", map[string]string{"user_id": "player_a", "mfa_code": "654321"})
	if rDeny3.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 player login on admin origin, got %d", rDeny3.StatusCode)
	}

	// 4. CSRF / Origin cruzado e CORS restritivo
	rCSRF, _ := doJSONReq(t, client, http.MethodPost, playerOrigin+"/api/profile/preferences", adminOrigin, loginRes.CSRFToken, "", nil)
	if rCSRF.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 cross-origin CSRF, got %d", rCSRF.StatusCode)
	}
	rCORS, _ := doJSONReq(t, client, http.MethodOptions, playerOrigin+"/api/me", "http://evil.localhost:9999", "", "", nil)
	if got := rCORS.Header.Get("Access-Control-Allow-Origin"); got != "" {
		t.Fatalf("expected empty ACAO for untrusted origin, got %q", got)
	}

	// 5. Admin MFA fail-closed + Step-up reauth + Revogação + Rate limit
	adminClient, adminJar := newLoopbackJarClient(t)
	rNoMFA, _ := doJSONReq(t, adminClient, http.MethodPost, adminOrigin+"/api/login", adminOrigin, "", "", map[string]string{"user_id": "access_admin_01"})
	if rNoMFA.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 admin login without MFA, got %d", rNoMFA.StatusCode)
	}
	rAdmOK, rawAdm := doJSONReq(t, adminClient, http.MethodPost, adminOrigin+"/api/login", adminOrigin, "", "", map[string]string{"user_id": "access_admin_01", "mfa_code": "654321"})
	if rAdmOK.StatusCode != http.StatusOK {
		t.Fatalf("admin MFA login failed: %d %s", rAdmOK.StatusCode, string(rawAdm))
	}
	var admRes struct{ CSRFToken string `json:"csrf_token"` }
	_ = json.Unmarshal(rawAdm, &admRes)
	var adminBearer string
	for _, c := range adminJar.Cookies(aURL) {
		if c.Name == "cz_admin_sid" {
			adminBearer = c.Value
		}
	}

	// Avança relógio 6m -> step-up expirado -> /api/reauth -> volta a passar
	clkMu.Lock()
	now = now.Add(6 * time.Minute)
	clkMu.Unlock()
	rStale, _ := doJSONReq(t, adminClient, http.MethodPost, adminOrigin+"/api/admin/sensitive-action", adminOrigin, admRes.CSRFToken, "", nil)
	if rStale.StatusCode != http.StatusForbidden {
		t.Fatalf("expected 403 stale step-up, got %d", rStale.StatusCode)
	}
	rReauth, _ := doJSONReq(t, adminClient, http.MethodPost, adminOrigin+"/api/reauth", adminOrigin, admRes.CSRFToken, "", map[string]string{"mfa_code": "654321"})
	if rReauth.StatusCode != http.StatusOK {
		t.Fatalf("step-up reauth failed: %d", rReauth.StatusCode)
	}
	rSensOK, _ := doJSONReq(t, adminClient, http.MethodPost, adminOrigin+"/api/admin/sensitive-action", adminOrigin, admRes.CSRFToken, "", nil)
	if rSensOK.StatusCode != http.StatusOK {
		t.Fatalf("sensitive action after step-up failed: %d", rSensOK.StatusCode)
	}

	// Logout revoga sessão no servidor (mesmo com Bearer anterior capturado)
	rOut, _ := doJSONReq(t, adminClient, http.MethodPost, adminOrigin+"/api/logout", adminOrigin, admRes.CSRFToken, "", nil)
	if rOut.StatusCode != http.StatusOK {
		t.Fatalf("admin logout failed: %d", rOut.StatusCode)
	}
	rAfterOut, _ := doJSONReq(t, adminClient, http.MethodGet, adminOrigin+"/api/admin/audit", adminOrigin, "", adminBearer, nil)
	if rAfterOut.StatusCode != http.StatusUnauthorized {
		t.Fatalf("expected 401 after logout revocation, got %d", rAfterOut.StatusCode)
	}

	// Rate limit (RateLimitMax=4; 5a tentativa na janela dispara 429)
	var got429 bool
	for i := 0; i < 5; i++ {
		rlResp, _ := doJSONReq(t, adminClient, http.MethodPost, adminOrigin+"/api/login", adminOrigin, "", "", map[string]string{"user_id": "access_admin_01"})
		if rlResp.StatusCode == http.StatusTooManyRequests {
			got429 = true
			break
		}
	}
	if !got429 {
		t.Fatalf("expected 429 rate limit on admin login")
	}

	// Trilha de auditoria não vaza token JWT, segredo nem código MFA
	auditBytes, _ := json.Marshal(aGw.Audits())
	auditStr := string(auditBytes)
	if strings.Contains(auditStr, "654321") || strings.Contains(auditStr, "eyJ") || strings.Contains(auditStr, admRes.CSRFToken) {
		t.Fatalf("sensitive credential leaked in admin audit trail: %s", auditStr)
	}
}

func TestCookieAttributesForceSecureAndHostOnly(t *testing.T) {
	rec := httptest.NewRecorder()
	gw := iso.NewGateway(iso.GatewayConfig{
		Host: "admin.localhost", AllowedOrigin: "https://admin.localhost",
		Issuer: "core-zero-pam-admin", Audience: "core-zero-admin-api",
		CookiePrefix: "cz_admin", SameSite: http.SameSiteStrictMode, ForceSecure: true,
		SigningKey: []byte("lab-admin-hmac-key-05b-32bytes!!"), RequireMFA: true,
	}, []iso.SyntheticAccount{
		{UserID: "access_admin_01", Role: "ACCESS_ADMIN", IsAdmin: true, MFAEnabled: true, ExpectedMFACode: "654321", Scopes: []string{"admin:audit:read"}},
	})
	req := httptest.NewRequest(http.MethodPost, "/api/login", strings.NewReader(`{"user_id":"access_admin_01","mfa_code":"654321"}`))
	req.Header.Set("Origin", "https://admin.localhost")
	gw.Handler().ServeHTTP(rec, req)
	if rec.Code != http.StatusOK {
		t.Fatalf("expected 200, got %d", rec.Code)
	}
	cookies := rec.Result().Cookies()
	if len(cookies) != 2 {
		t.Fatalf("expected 2 cookies, got %d", len(cookies))
	}
	for _, c := range cookies {
		if c.Domain != "" || !c.Secure || c.SameSite != http.SameSiteStrictMode {
			t.Fatalf("unexpected cookie attributes for %s: Domain=%q Secure=%v SameSite=%v", c.Name, c.Domain, c.Secure, c.SameSite)
		}
		if c.Name == "cz_admin_sid" && !c.HttpOnly {
			t.Fatalf("session cookie cz_admin_sid must be HttpOnly")
		}
	}
}
