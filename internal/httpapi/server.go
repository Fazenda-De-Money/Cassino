package httpapi

import (
	"context"
	"crypto/subtle"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"strings"
	"time"

	"core-zero/api"
	"core-zero/internal/audit"
	"core-zero/internal/auth"
	"core-zero/internal/engine"
	"core-zero/internal/model"
	"core-zero/internal/observability"
	"core-zero/internal/rng"
	"core-zero/internal/wallet"
)

const maxHTTPBodyBytes = 1 << 20 // 1 MiB

// ServerConfig define dependências e chaves administrativas locais do servidor HTTP.
type ServerConfig struct {
	Engine           *engine.Engine
	RNG              *rng.CryptoProvider
	Registry         *model.Registry
	Wallet           wallet.Adapter
	Sessions         *auth.SessionRegistry
	Audit            *audit.Logger
	Metrics          *observability.Metrics
	JWTVerifier      *auth.JWTVerifier
	RequirePlayerJWT bool
	AdminKey         string
	MaxInFlight      int
	RequestTimeout   time.Duration
	Logger           *slog.Logger
}

// Server expõe a API HTTP local do Game Engine (exclusiva para loopback).
type Server struct {
	cfg         ServerConfig
	mux         *http.ServeMux
	inFlightSem chan struct{}
}

// NewServer cria o servidor HTTP configurado e valida a presença da AdminKey.
func NewServer(cfg ServerConfig) (*Server, error) {
	if cfg.Engine == nil || cfg.RNG == nil || cfg.Registry == nil || cfg.Wallet == nil || cfg.Sessions == nil || cfg.Audit == nil {
		return nil, errors.New("httpapi: all dependencies must be non-nil")
	}
	if strings.TrimSpace(cfg.AdminKey) == "" {
		return nil, errors.New("httpapi: AdminKey is required")
	}
	if cfg.JWTVerifier != nil && cfg.JWTVerifier.Enabled() {
		if err := auth.ValidateGameEngineAudience(cfg.JWTVerifier.Audience()); err != nil {
			return nil, err
		}
	}
	if cfg.RequirePlayerJWT && (cfg.JWTVerifier == nil || !cfg.JWTVerifier.Enabled()) {
		return nil, errors.New("httpapi: RequirePlayerJWT requires an enabled game-engine JWTVerifier")
	}
	if cfg.Logger == nil {
		cfg.Logger = observability.NewRedactedJSONLogger(io.Discard)
	}
	if cfg.Metrics == nil {
		cfg.Metrics = observability.NewMetrics()
	}
	if cfg.MaxInFlight <= 0 {
		cfg.MaxInFlight = 256
	}
	if cfg.RequestTimeout <= 0 {
		cfg.RequestTimeout = 10 * time.Second
	}
	s := &Server{
		cfg:         cfg,
		mux:         http.NewServeMux(),
		inFlightSem: make(chan struct{}, cfg.MaxInFlight),
	}
	s.registerRoutes()
	return s, nil
}

// Handler retorna o http.Handler com headers de segurança e logging estruturado.
func (s *Server) Handler() http.Handler {
	return s.withSecurityHeaders(s.mux)
}

func (s *Server) registerRoutes() {
	s.mux.HandleFunc("GET /healthz", s.handleHealthz)
	s.mux.HandleFunc("GET /readyz", s.handleReadyz)
	s.mux.HandleFunc("GET /openapi.yaml", s.handleOpenAPI)
	s.mux.HandleFunc("GET /v1/models", s.handleListModels)
	s.mux.HandleFunc("POST /v1/sessions", s.handleCreateSession)
	s.mux.HandleFunc("DELETE /v1/sessions/{session_id}", s.handleRevokeSession)
	s.mux.HandleFunc("POST /v1/sessions/{session_id}/rotate-seed", s.handleRotateSeed)
	s.mux.HandleFunc("POST /v1/rounds", s.handlePlayRound)
	s.mux.HandleFunc("GET /v1/rounds/{round_id}", s.handleGetRound)
	s.mux.HandleFunc("GET /v1/rounds/{round_id}/result", s.handleGetRoundResult)
	s.mux.HandleFunc("GET /v1/rounds/{round_id}/player-view", s.handleGetRoundPlayerView)
	s.mux.HandleFunc("POST /v1/crash/rounds", s.handleCrashBet)
	s.mux.HandleFunc("GET /v1/crash/rounds/{round_id}", s.handleCrashGet)
	s.mux.HandleFunc("POST /v1/crash/rounds/{round_id}/cashout", s.handleCrashCashout)
	s.mux.HandleFunc("POST /v1/verify", s.handleVerify)
	s.mux.HandleFunc("GET /v1/recovery/status", s.requireAdmin(s.handleRecoveryStatus))
	s.mux.HandleFunc("POST /v1/recovery/run", s.requireAdmin(s.handleRecoveryRun))
	s.mux.HandleFunc("GET /metrics", s.requireAdmin(s.cfg.Metrics.Handler().ServeHTTP))
}

func (s *Server) withSecurityHeaders(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("X-Frame-Options", "DENY")
		w.Header().Set("Cache-Control", "no-store")

		select {
		case s.inFlightSem <- struct{}{}:
			defer func() { <-s.inFlightSem }()
		default:
			s.cfg.Metrics.ObserveHTTP(r.Method, r.URL.Path, http.StatusServiceUnavailable, time.Since(start))
			writeError(w, http.StatusServiceUnavailable, "server_busy", "max in-flight requests exceeded")
			return
		}

		s.cfg.Metrics.IncInFlight()
		defer s.cfg.Metrics.DecInFlight()

		ctx, cancel := context.WithTimeout(r.Context(), s.cfg.RequestTimeout)
		defer cancel()

		sw := &statusRecorder{ResponseWriter: w, status: http.StatusOK}
		next.ServeHTTP(sw, r.WithContext(ctx))
		dur := time.Since(start)
		s.cfg.Metrics.ObserveHTTP(r.Method, r.URL.Path, sw.status, dur)
		s.cfg.Logger.InfoContext(ctx, "game_engine_http",
			"method", r.Method,
			"path", r.URL.Path,
			"status", sw.status,
			"duration_ms", dur.Milliseconds(),
		)
	})
}

type statusRecorder struct {
	http.ResponseWriter
	status int
}

func (w *statusRecorder) WriteHeader(code int) {
	w.status = code
	w.ResponseWriter.WriteHeader(code)
}

func (s *Server) isAdminRequest(r *http.Request) bool {
	provided := strings.TrimSpace(r.Header.Get("X-Admin-Key"))
	if len(provided) == 0 || len(provided) != len(s.cfg.AdminKey) {
		return false
	}
	return subtle.ConstantTimeCompare([]byte(provided), []byte(s.cfg.AdminKey)) == 1
}

func (s *Server) requireAdmin(next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if !s.isAdminRequest(r) {
			writeError(w, http.StatusUnauthorized, "unauthorized", "valid X-Admin-Key required")
			return
		}
		next(w, r)
	}
}

func extractBearerToken(r *http.Request) string {
	authz := strings.TrimSpace(r.Header.Get("Authorization"))
	if len(authz) > 7 && strings.EqualFold(authz[:7], "Bearer ") {
		return strings.TrimSpace(authz[7:])
	}
	return ""
}

func (s *Server) verifyPlayerJWTIfPresent(r *http.Request, expectedPlayerID, requiredScope string) (int, string, string) {
	if s.cfg.JWTVerifier == nil || !s.cfg.JWTVerifier.Enabled() {
		if s.cfg.RequirePlayerJWT {
			return http.StatusServiceUnavailable, "jwt_not_configured", "HS256 verifier required"
		}
		return 0, "", ""
	}
	bearer := extractBearerToken(r)
	if bearer == "" {
		if s.cfg.RequirePlayerJWT {
			return http.StatusUnauthorized, "unauthorized", "Authorization Bearer JWT required"
		}
		return 0, "", ""
	}
	principal, err := s.cfg.JWTVerifier.VerifyContext(r.Context(), bearer)
	if err != nil {
		if errors.Is(err, auth.ErrRevocationUnavailable) {
			return http.StatusServiceUnavailable, "revocation_unavailable", err.Error()
		}
		if errors.Is(err, auth.ErrTokenRevoked) {
			return http.StatusUnauthorized, "token_revoked", err.Error()
		}
		return http.StatusUnauthorized, "unauthorized", err.Error()
	}
	if err := principal.AuthorizePlayerAction(expectedPlayerID, requiredScope); err != nil {
		if errors.Is(err, auth.ErrInsufficientScope) {
			return http.StatusForbidden, "insufficient_scope", err.Error()
		}
		return http.StatusForbidden, "forbidden", err.Error()
	}
	return 0, "", ""
}

func (s *Server) authenticateInternalServiceRead(r *http.Request, requiredScope string) (bool, int, string, string) {
	bearer := extractBearerToken(r)
	if bearer == "" {
		return false, 0, "", ""
	}
	if s.cfg.JWTVerifier == nil || !s.cfg.JWTVerifier.Enabled() {
		return false, http.StatusServiceUnavailable, "jwt_not_configured", "HS256 verifier required"
	}
	principal, err := s.cfg.JWTVerifier.VerifyContext(r.Context(), bearer)
	if err != nil {
		if errors.Is(err, auth.ErrRevocationUnavailable) {
			return false, http.StatusServiceUnavailable, "revocation_unavailable", err.Error()
		}
		if errors.Is(err, auth.ErrTokenRevoked) {
			return false, http.StatusUnauthorized, "token_revoked", err.Error()
		}
		return false, http.StatusUnauthorized, "unauthorized", err.Error()
	}
	if err := principal.AuthorizeServiceRead(requiredScope); err != nil {
		return false, http.StatusForbidden, "insufficient_scope", err.Error()
	}
	return true, 0, "", ""
}

func (s *Server) handleHealthz(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func (s *Server) handleReadyz(w http.ResponseWriter, r *http.Request) {
	ctx, cancel := context.WithTimeout(r.Context(), 1*time.Second)
	defer cancel()

	persState := "up"
	persErr := s.cfg.Engine.PersistenceHealthCheck()
	s.cfg.Metrics.SetPersistenceHealthy(persErr == nil)
	if persErr != nil {
		persState = "down"
	}

	snap := s.cfg.Engine.RecoveryStatus()
	s.cfg.Metrics.SetRecoveryPending(snap.PendingCount)

	fcState := "up"
	fcErr := s.cfg.Wallet.HealthCheck(ctx)
	if fcErr != nil {
		fcState = "down"
	}

	payload := map[string]any{
		"status":           "ready",
		"financial_core":   fcState,
		"persistence":      persState,
		"recovery_pending": snap.PendingCount,
	}
	if fcErr != nil || persErr != nil {
		payload["status"] = "unavailable"
		if fcErr != nil {
			payload["error"] = fcErr.Error()
		} else {
			payload["error"] = persErr.Error()
		}
		writeJSON(w, http.StatusServiceUnavailable, payload)
		return
	}
	writeJSON(w, http.StatusOK, payload)
}

func (s *Server) handleOpenAPI(w http.ResponseWriter, _ *http.Request) {
	w.Header().Set("Content-Type", "application/yaml; charset=utf-8")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(api.GameEngineOpenAPI)
}

func (s *Server) handleListModels(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, map[string]any{
		"currency": model.Currency,
		"models":   s.cfg.Registry.List(),
	})
}

func decodeStrictJSON(w http.ResponseWriter, r *http.Request, dst any) error {
	r.Body = http.MaxBytesReader(w, r.Body, maxHTTPBodyBytes)
	dec := json.NewDecoder(r.Body)
	dec.DisallowUnknownFields()
	if err := dec.Decode(dst); err != nil {
		return err
	}
	var trailing any
	if err := dec.Decode(&trailing); err != io.EOF {
		return errors.New("unexpected trailing JSON content")
	}
	return nil
}

func writeError(w http.ResponseWriter, status int, code, msg string) {
	writeJSON(w, status, map[string]string{
		"code":  code,
		"error": msg,
	})
}

func writeJSON(w http.ResponseWriter, status int, payload any) {
	w.Header().Set("Content-Type", "application/json; charset=utf-8")
	w.WriteHeader(status)
	_ = json.NewEncoder(w).Encode(payload)
}
