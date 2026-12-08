package identityisolation

import (
	"crypto/hmac"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/hex"
	"encoding/json"
	"errors"
	"net/http"
	"slices"
	"strings"
	"sync"
	"time"
)

// GatewayConfig define o contexto isolado de origem, cookies, JWT, MFA e CORS de um gateway.
type GatewayConfig struct {
	Host            string
	AllowedOrigin   string
	Issuer          string
	Audience        string
	CookiePrefix    string
	SameSite        http.SameSite
	ForceSecure     bool
	SigningKey      []byte
	RequireMFA      bool
	StepUpWindow    time.Duration
	SessionTTL      time.Duration
	RateLimitMax    int
	RateLimitWindow time.Duration
	NowFn           func() time.Time
}

// SyntheticAccount representa uma conta sintética de laboratório registrada no gateway.
type SyntheticAccount struct {
	UserID          string
	Role            string
	Scopes          []string
	IsAdmin         bool
	MFAEnabled      bool
	ExpectedMFACode string
}

// SessionRecord armazena o estado autoritativo server-side de uma sessão autenticada.
type SessionRecord struct {
	SessionID   string
	TokenID     string
	UserID      string
	Role        string
	Scopes      []string
	CSRFToken   string
	MFAVerified bool
	ReauthAt    time.Time
	ExpiresAt   time.Time
	Revoked     bool
}

// AuditEntry registra eventos de segurança sem armazenar segredos, cookies ou tokens.
type AuditEntry struct {
	Timestamp time.Time `json:"timestamp"`
	Host      string    `json:"host"`
	ActorID   string    `json:"actor_id"`
	Action    string    `json:"action"`
	Outcome   string    `json:"outcome"`
	Detail    string    `json:"detail"`
}

type tokenHeader struct {
	Alg string `json:"alg"`
	Typ string `json:"typ"`
}

type tokenClaims struct {
	Issuer    string   `json:"iss"`
	Subject   string   `json:"sub"`
	Audience  string   `json:"aud"`
	Role      string   `json:"role"`
	Scopes    []string `json:"scopes"`
	SessionID string   `json:"sid"`
	TokenID   string   `json:"jti"`
	IssuedAt  int64    `json:"iat"`
	ExpiresAt int64    `json:"exp"`
}

// Gateway implementa autenticação, cookies host-only, CSRF, CORS, MFA e revogação isolados.
type Gateway struct {
	cfg      GatewayConfig
	mu       sync.RWMutex
	accounts map[string]SyntheticAccount
	sessions map[string]*SessionRecord
	attempts map[string][]time.Time
	audits   []AuditEntry
	mux      *http.ServeMux
}

// NewGateway cria um gateway isolado para player.localhost ou admin.localhost.
func NewGateway(cfg GatewayConfig, accounts []SyntheticAccount) *Gateway {
	if cfg.StepUpWindow <= 0 {
		cfg.StepUpWindow = 5 * time.Minute
	}
	if cfg.SessionTTL <= 0 {
		cfg.SessionTTL = 15 * time.Minute
	}
	if cfg.RateLimitMax <= 0 {
		cfg.RateLimitMax = 20
	}
	if cfg.RateLimitWindow <= 0 {
		cfg.RateLimitWindow = time.Minute
	}
	if cfg.NowFn == nil {
		cfg.NowFn = time.Now
	}
	acctMap := make(map[string]SyntheticAccount, len(accounts))
	for _, a := range accounts {
		acctMap[a.UserID] = a
	}
	g := &Gateway{
		cfg:      cfg,
		accounts: acctMap,
		sessions: make(map[string]*SessionRecord),
		attempts: make(map[string][]time.Time),
		mux:      http.NewServeMux(),
	}
	g.registerRoutes()
	return g
}

// Handler retorna o roteador com cabeçalhos defensivos e CORS restritivo por origem.
func (g *Gateway) Handler() http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		g.applySecurityAndCORS(w, r)
		if r.Method == http.MethodOptions {
			w.WriteHeader(http.StatusNoContent)
			return
		}
		g.mux.ServeHTTP(w, r)
	})
}

// Audits devolve uma cópia da trilha de auditoria do gateway.
func (g *Gateway) Audits() []AuditEntry {
	g.mu.RLock()
	defer g.mu.RUnlock()
	out := make([]AuditEntry, len(g.audits))
	copy(out, g.audits)
	return out
}

func (g *Gateway) registerRoutes() {
	g.mux.HandleFunc("POST /api/login", g.handleLogin)
	g.mux.HandleFunc("POST /api/logout", g.handleLogout)
	g.mux.HandleFunc("POST /api/reauth", g.handleStepUpReauth)
	g.mux.HandleFunc("GET /api/me", g.handleMe)
	g.mux.HandleFunc("POST /api/profile/preferences", g.handlePlayerPrefs)
	g.mux.HandleFunc("GET /api/admin/audit", g.handleAdminAudit)
	g.mux.HandleFunc("POST /api/admin/sensitive-action", g.handleAdminSensitiveAction)
}

func (g *Gateway) applySecurityAndCORS(w http.ResponseWriter, r *http.Request) {
	w.Header().Set("X-Content-Type-Options", "nosniff")
	w.Header().Set("X-Frame-Options", "DENY")
	w.Header().Set("Cache-Control", "no-store")
	w.Header().Set("Vary", "Origin")
	origin := strings.TrimSpace(r.Header.Get("Origin"))
	if origin != "" && g.cfg.AllowedOrigin != "" && origin == g.cfg.AllowedOrigin {
		w.Header().Set("Access-Control-Allow-Origin", g.cfg.AllowedOrigin)
		w.Header().Set("Access-Control-Allow-Credentials", "true")
		w.Header().Set("Access-Control-Allow-Headers", "Content-Type, X-CSRF-Token, Authorization")
		w.Header().Set("Access-Control-Allow-Methods", "GET, POST, OPTIONS")
	}
}

func (g *Gateway) allowRate(key string) bool {
	now := g.cfg.NowFn().UTC()
	cutoff := now.Add(-g.cfg.RateLimitWindow)
	g.mu.Lock()
	defer g.mu.Unlock()
	prev := g.attempts[key]
	kept := prev[:0]
	for _, ts := range prev {
		if ts.After(cutoff) {
			kept = append(kept, ts)
		}
	}
	if len(kept) >= g.cfg.RateLimitMax {
		g.attempts[key] = kept
		return false
	}
	g.attempts[key] = append(kept, now)
	return true
}

func (g *Gateway) recordAudit(actorID, action, outcome, detail string) {
	g.mu.Lock()
	defer g.mu.Unlock()
	g.audits = append(g.audits, AuditEntry{
		Timestamp: g.cfg.NowFn().UTC(),
		Host:      g.cfg.Host,
		ActorID:   actorID,
		Action:    action,
		Outcome:   outcome,
		Detail:    detail,
	})
}

func (g *Gateway) sidCookieName() string  { return g.cfg.CookiePrefix + "_sid" }
func (g *Gateway) csrfCookieName() string { return g.cfg.CookiePrefix + "_csrf" }

func (g *Gateway) handleLogin(w http.ResponseWriter, r *http.Request) {
	if !g.allowRate("login:" + g.cfg.Host) {
		g.recordAudit("anonymous", "LOGIN", "DENIED", "rate_limited")
		writeJSONError(w, http.StatusTooManyRequests, "RATE_LIMITED", "limite de tentativas excedido")
		return
	}
	if !g.verifyOrigin(r) {
		g.recordAudit("anonymous", "LOGIN", "DENIED", "origin_rejected")
		writeJSONError(w, http.StatusForbidden, "ORIGIN_REJECTED", "origem não autorizada")
		return
	}
	var req struct {
		UserID  string `json:"user_id"`
		MFACode string `json:"mfa_code"`
	}
	if err := decodeStrictBody(r, &req); err != nil {
		writeJSONError(w, http.StatusBadRequest, "INVALID_JSON", "payload inválido")
		return
	}

	g.mu.RLock()
	acct, ok := g.accounts[req.UserID]
	g.mu.RUnlock()
	if !ok {
		g.recordAudit(req.UserID, "LOGIN", "DENIED", "unknown_account")
		writeJSONError(w, http.StatusUnauthorized, "INVALID_CREDENTIALS", "credenciais inválidas")
		return
	}
	if g.cfg.RequireMFA && !acct.IsAdmin {
		g.recordAudit(acct.UserID, "LOGIN", "DENIED", "player_blocked_on_admin_origin")
		writeJSONError(w, http.StatusForbidden, "ADMIN_CONTEXT_REQUIRED", "conta sem perfil administrativo")
		return
	}
	if !g.cfg.RequireMFA && acct.IsAdmin {
		g.recordAudit(acct.UserID, "LOGIN", "DENIED", "admin_blocked_on_player_origin")
		writeJSONError(w, http.StatusForbidden, "PLAYER_CONTEXT_REQUIRED", "conta administrativa deve usar admin.localhost")
		return
	}
	mfaOK := false
	if g.cfg.RequireMFA {
		if !acct.MFAEnabled || req.MFACode == "" || subtle.ConstantTimeCompare([]byte(req.MFACode), []byte(acct.ExpectedMFACode)) != 1 {
			g.recordAudit(acct.UserID, "LOGIN", "DENIED", "mfa_failed_or_missing")
			writeJSONError(w, http.StatusForbidden, "MFA_REQUIRED", "segundo fator obrigatório inválido ou ausente")
			return
		}
		mfaOK = true
	}

	sid, errSid := randomHex(16)
	jti, errJti := randomHex(16)
	csrf, errCsrf := randomHex(16)
	if errSid != nil || errJti != nil || errCsrf != nil {
		writeJSONError(w, http.StatusInternalServerError, "ENTROPY_ERROR", "falha ao gerar identificadores de sessão")
		return
	}

	now := g.cfg.NowFn().UTC()
	rec := &SessionRecord{
		SessionID: sid, TokenID: jti, UserID: acct.UserID, Role: acct.Role,
		Scopes: slices.Clone(acct.Scopes), CSRFToken: csrf,
		MFAVerified: mfaOK, ReauthAt: now, ExpiresAt: now.Add(g.cfg.SessionTTL),
	}
	token, err := g.signSessionToken(*rec)
	if err != nil {
		writeJSONError(w, http.StatusInternalServerError, "TOKEN_ERROR", "falha ao emitir sessão")
		return
	}
	g.mu.Lock()
	g.sessions[sid] = rec
	g.mu.Unlock()
	g.setSessionCookies(w, token, csrf, int(g.cfg.SessionTTL.Seconds()))
	g.recordAudit(acct.UserID, "LOGIN", "SUCCESS", "session_issued")
	writeJSONStatus(w, http.StatusOK, map[string]any{
		"user_id": acct.UserID, "role": acct.Role, "aud": g.cfg.Audience, "csrf_token": csrf,
	})
}

func (g *Gateway) handleLogout(w http.ResponseWriter, r *http.Request) {
	sess, ok := g.authenticate(w, r, true)
	if !ok {
		return
	}
	g.mu.Lock()
	if live := g.sessions[sess.SessionID]; live != nil {
		live.Revoked = true
	}
	g.mu.Unlock()
	g.setSessionCookies(w, "", "", -1)
	g.recordAudit(sess.UserID, "LOGOUT", "SUCCESS", "session_revoked")
	writeJSONStatus(w, http.StatusOK, map[string]string{"status": "revoked"})
}

func (g *Gateway) handleStepUpReauth(w http.ResponseWriter, r *http.Request) {
	sess, ok := g.authenticate(w, r, true)
	if !ok {
		return
	}
	var req struct {
		MFACode string `json:"mfa_code"`
	}
	if err := decodeStrictBody(r, &req); err != nil {
		writeJSONError(w, http.StatusBadRequest, "INVALID_JSON", "payload inválido")
		return
	}
	g.mu.RLock()
	acct := g.accounts[sess.UserID]
	g.mu.RUnlock()
	if subtle.ConstantTimeCompare([]byte(req.MFACode), []byte(acct.ExpectedMFACode)) != 1 {
		g.recordAudit(sess.UserID, "STEPUP_REAUTH", "DENIED", "invalid_mfa")
		writeJSONError(w, http.StatusForbidden, "MFA_INVALID", "código MFA inválido")
		return
	}
	g.mu.Lock()
	if live := g.sessions[sess.SessionID]; live != nil {
		live.ReauthAt = g.cfg.NowFn().UTC()
	}
	g.mu.Unlock()
	g.recordAudit(sess.UserID, "STEPUP_REAUTH", "SUCCESS", "reauth_refreshed")
	writeJSONStatus(w, http.StatusOK, map[string]string{"status": "reauthenticated"})
}

func (g *Gateway) handleMe(w http.ResponseWriter, r *http.Request) {
	sess, ok := g.authenticate(w, r, false)
	if !ok {
		return
	}
	writeJSONStatus(w, http.StatusOK, map[string]any{"user_id": sess.UserID, "role": sess.Role, "aud": g.cfg.Audience})
}

func (g *Gateway) handlePlayerPrefs(w http.ResponseWriter, r *http.Request) {
	sess, ok := g.authenticate(w, r, true)
	if !ok {
		return
	}
	if !slices.Contains(sess.Scopes, "player:self:write") {
		g.recordAudit(sess.UserID, "PLAYER_PREFS", "DENIED", "missing_scope")
		writeJSONError(w, http.StatusForbidden, "FORBIDDEN_SCOPE", "escopo insuficiente")
		return
	}
	writeJSONStatus(w, http.StatusOK, map[string]string{"status": "updated", "owner_id": sess.UserID})
}

func (g *Gateway) handleAdminAudit(w http.ResponseWriter, r *http.Request) {
	if !g.cfg.RequireMFA {
		writeJSONError(w, http.StatusNotFound, "NOT_FOUND", "rota inexistente nesta origem")
		return
	}
	sess, ok := g.authenticate(w, r, false)
	if !ok {
		return
	}
	if !sess.MFAVerified || !slices.Contains(sess.Scopes, "admin:audit:read") {
		g.recordAudit(sess.UserID, "ADMIN_AUDIT_READ", "DENIED", "insufficient_privileges")
		writeJSONError(w, http.StatusForbidden, "FORBIDDEN_ADMIN", "acesso administrativo negado")
		return
	}
	writeJSONStatus(w, http.StatusOK, map[string]any{"items": g.Audits()})
}

func (g *Gateway) handleAdminSensitiveAction(w http.ResponseWriter, r *http.Request) {
	if !g.cfg.RequireMFA {
		writeJSONError(w, http.StatusNotFound, "NOT_FOUND", "rota inexistente nesta origem")
		return
	}
	sess, ok := g.authenticate(w, r, true)
	if !ok {
		return
	}
	if !slices.Contains(sess.Scopes, "admin:roles:manage") {
		writeJSONError(w, http.StatusForbidden, "FORBIDDEN_SCOPE", "escopo administrativo insuficiente")
		return
	}
	if g.cfg.NowFn().UTC().Sub(sess.ReauthAt) > g.cfg.StepUpWindow {
		g.recordAudit(sess.UserID, "ADMIN_SENSITIVE_ACTION", "DENIED", "stepup_expired")
		writeJSONError(w, http.StatusForbidden, "STEPUP_REAUTH_REQUIRED", "reautenticação recente obrigatória")
		return
	}
	g.recordAudit(sess.UserID, "ADMIN_SENSITIVE_ACTION", "SUCCESS", "executed")
	writeJSONStatus(w, http.StatusOK, map[string]string{"status": "executed", "actor_id": sess.UserID})
}

func (g *Gateway) authenticate(w http.ResponseWriter, r *http.Request, requireCSRF bool) (SessionRecord, bool) {
	rawToken := ""
	if c, err := r.Cookie(g.sidCookieName()); err == nil {
		rawToken = c.Value
	} else if authz := strings.TrimSpace(r.Header.Get("Authorization")); len(authz) > 7 && strings.EqualFold(authz[:7], "Bearer ") {
		rawToken = strings.TrimSpace(authz[7:])
	}
	if rawToken == "" {
		writeJSONError(w, http.StatusUnauthorized, "UNAUTHENTICATED", "sessão ausente")
		return SessionRecord{}, false
	}
	claims, err := g.verifySessionToken(rawToken)
	if err != nil {
		g.recordAudit("unknown", "AUTH_VERIFY", "DENIED", "invalid_token")
		writeJSONError(w, http.StatusUnauthorized, "INVALID_TOKEN", "token inválido ou audiência incompatível")
		return SessionRecord{}, false
	}
	g.mu.RLock()
	live := g.sessions[claims.SessionID]
	var snap SessionRecord
	hasSession := live != nil
	if hasSession {
		snap = *live
		snap.Scopes = slices.Clone(live.Scopes)
	}
	g.mu.RUnlock()

	now := g.cfg.NowFn().UTC()
	if !hasSession || snap.Revoked || snap.TokenID != claims.TokenID || !snap.ExpiresAt.After(now) {
		g.recordAudit(claims.Subject, "AUTH_VERIFY", "DENIED", "session_revoked_or_expired")
		writeJSONError(w, http.StatusUnauthorized, "SESSION_REVOKED", "sessão revogada ou expirada")
		return SessionRecord{}, false
	}
	if requireCSRF && (!g.verifyOrigin(r) || !g.verifyCSRFToken(r, snap.CSRFToken)) {
		g.recordAudit(snap.UserID, "CSRF_CHECK", "DENIED", "csrf_failed")
		writeJSONError(w, http.StatusForbidden, "CSRF_FAILED", "falha de validação CSRF/origem")
		return SessionRecord{}, false
	}
	return snap, true
}

func (g *Gateway) verifyOrigin(r *http.Request) bool {
	origin := strings.TrimSpace(r.Header.Get("Origin"))
	return origin != "" && g.cfg.AllowedOrigin != "" && origin == g.cfg.AllowedOrigin
}

func (g *Gateway) verifyCSRFToken(r *http.Request, expected string) bool {
	hdr := r.Header.Get("X-CSRF-Token")
	cookie, err := r.Cookie(g.csrfCookieName())
	if err != nil || hdr == "" || cookie.Value == "" || expected == "" {
		return false
	}
	return subtle.ConstantTimeCompare([]byte(hdr), []byte(expected)) == 1 &&
		subtle.ConstantTimeCompare([]byte(cookie.Value), []byte(expected)) == 1
}

func (g *Gateway) setSessionCookies(w http.ResponseWriter, token, csrf string, maxAge int) {
	// Cookie host-only (Domain omitido) com exceção Secure=false explícita para loopback HTTP;
	// CSRF usa HttpOnly=false intencionalmente no padrão double-submit com validação server-side.
	// #nosec G124 -- Secure é ativado em HTTPS via ForceSecure; csfr double-submit exige leitura no cliente da própria origem.
	http.SetCookie(w, &http.Cookie{
		Name: g.sidCookieName(), Value: token, Path: "/", HttpOnly: true, Secure: g.cfg.ForceSecure, SameSite: g.cfg.SameSite, MaxAge: maxAge,
	})
	// #nosec G124 -- Cookie anti-CSRF (não carrega credencial de sessão); validado em conjunto com Origin e sessão.
	http.SetCookie(w, &http.Cookie{
		Name: g.csrfCookieName(), Value: csrf, Path: "/", HttpOnly: false, Secure: g.cfg.ForceSecure, SameSite: g.cfg.SameSite, MaxAge: maxAge,
	})
}

func (g *Gateway) signSessionToken(rec SessionRecord) (string, error) {
	hdrJSON, err := json.Marshal(tokenHeader{Alg: "HS256", Typ: "JWT"})
	if err != nil {
		return "", err
	}
	claimsJSON, err := json.Marshal(tokenClaims{
		Issuer: g.cfg.Issuer, Subject: rec.UserID, Audience: g.cfg.Audience,
		Role: rec.Role, Scopes: rec.Scopes, SessionID: rec.SessionID,
		TokenID: rec.TokenID, IssuedAt: rec.ReauthAt.Unix(), ExpiresAt: rec.ExpiresAt.Unix(),
	})
	if err != nil {
		return "", err
	}
	input := base64.RawURLEncoding.EncodeToString(hdrJSON) + "." + base64.RawURLEncoding.EncodeToString(claimsJSON)
	mac := hmac.New(sha256.New, g.cfg.SigningKey)
	_, _ = mac.Write([]byte(input))
	return input + "." + base64.RawURLEncoding.EncodeToString(mac.Sum(nil)), nil
}

func (g *Gateway) verifySessionToken(raw string) (tokenClaims, error) {
	parts := strings.Split(raw, ".")
	if len(parts) != 3 {
		return tokenClaims{}, errors.New("malformed")
	}
	hdrBytes, err := base64.RawURLEncoding.DecodeString(parts[0])
	if err != nil {
		return tokenClaims{}, err
	}
	var hdr tokenHeader
	if err := json.Unmarshal(hdrBytes, &hdr); err != nil || hdr.Alg != "HS256" || hdr.Typ != "JWT" {
		return tokenClaims{}, errors.New("bad header")
	}
	sig, err := base64.RawURLEncoding.DecodeString(parts[2])
	if err != nil || len(sig) != sha256.Size {
		return tokenClaims{}, errors.New("bad sig")
	}
	mac := hmac.New(sha256.New, g.cfg.SigningKey)
	_, _ = mac.Write([]byte(parts[0] + "." + parts[1]))
	if subtle.ConstantTimeCompare(sig, mac.Sum(nil)) != 1 {
		return tokenClaims{}, errors.New("sig mismatch")
	}
	payloadBytes, err := base64.RawURLEncoding.DecodeString(parts[1])
	if err != nil {
		return tokenClaims{}, err
	}
	var c tokenClaims
	if err := json.Unmarshal(payloadBytes, &c); err != nil {
		return tokenClaims{}, err
	}
	now := g.cfg.NowFn().UTC().Unix()
	if c.Issuer != g.cfg.Issuer || c.Audience != g.cfg.Audience || c.ExpiresAt <= now || c.Subject == "" || c.SessionID == "" {
		return tokenClaims{}, errors.New("claims rejected")
	}
	return c, nil
}

func decodeStrictBody(r *http.Request, dst any) error {
	dec := json.NewDecoder(http.MaxBytesReader(nil, r.Body, 1<<16))
	dec.DisallowUnknownFields()
	return dec.Decode(dst)
}

func randomHex(n int) (string, error) {
	b := make([]byte, n)
	if _, err := rand.Read(b); err != nil {
		return "", err
	}
	return hex.EncodeToString(b), nil
}

func writeJSONStatus(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}

func writeJSONError(w http.ResponseWriter, status int, code, msg string) {
	writeJSONStatus(w, status, map[string]any{"error": map[string]string{"code": code, "message": msg}})
}
