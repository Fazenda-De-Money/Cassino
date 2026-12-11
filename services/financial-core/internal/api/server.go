package api

import (
	"bytes"
	"context"
	"crypto/subtle"
	"encoding/json"
	"errors"
	"io"
	"log/slog"
	"net/http"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/core-zero/financial-core/api"
	"github.com/core-zero/financial-core/internal/auth"
	"github.com/core-zero/financial-core/internal/cache"
	"github.com/core-zero/financial-core/internal/domain"
	"github.com/core-zero/financial-core/internal/ledger"
	"github.com/core-zero/financial-core/internal/telemetry"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgxpool"
	"go.opentelemetry.io/otel/attribute"
)

const (
	maxRequestBodyBytes = 1 << 20 // 1 MiB
	maxQueryLimit       = 200
	maxExpireLimit      = 500
)

type AuthConfig struct {
	ClientAPIKey     string
	PayoutAPIKey     string
	AdminAPIKey      string
	TokenSecret      string
	TokenKeys        map[string]string
	TokenIssuer      string
	TokenAudience    string
	RequireJTI       bool
	EnforceScopes    bool
	RevocationStore  auth.RevocationChecker
	AllowInsecureDev bool
}

type contextKey string

const principalContextKey contextKey = "auth_principal"

type Server struct {
	svc           *ledger.Service
	pool          *pgxpool.Pool
	cache         *cache.Client
	tel           *telemetry.Telemetry
	logger        *slog.Logger
	authCfg       AuthConfig
	verifier      *auth.Verifier
	mux           *http.ServeMux
	readyzTimeout time.Duration
}

func NewServer(svc *ledger.Service, pool *pgxpool.Pool, cacheClient *cache.Client, tel *telemetry.Telemetry, logger *slog.Logger, authCfg AuthConfig) *Server {
	if logger == nil {
		logger = slog.Default()
	}
	s := &Server{
		svc:           svc,
		pool:          pool,
		cache:         cacheClient,
		tel:           tel,
		logger:        logger,
		authCfg:       authCfg,
		verifier:      auth.NewVerifierWithKeys(authCfg.TokenKeys, authCfg.TokenSecret, authCfg.TokenIssuer, authCfg.TokenAudience),
		mux:           http.NewServeMux(),
		readyzTimeout: 500 * time.Millisecond,
	}
	s.verifier.SetRequireJTI(authCfg.RequireJTI)
	s.registerRoutes()
	return s
}

// SetReadyzTimeout ajusta o timeout de verificação do /readyz (útil para bancos remotos via TLS/pooler).
func (s *Server) SetReadyzTimeout(d time.Duration) {
	if d > 0 {
		s.readyzTimeout = d
	}
}

func (s *Server) Handler() http.Handler {
	return s.withObservability(s.mux)
}

func (s *Server) registerRoutes() {
	// Rotas públicas de saúde e especificação
	s.mux.HandleFunc("GET /healthz", s.handleHealthz)
	s.mux.HandleFunc("GET /readyz", s.handleReadyz)
	s.mux.HandleFunc("GET /openapi.yaml", s.handleOpenAPI)

	clientRoles := []string{auth.RolePlayer, auth.RoleService, auth.RoleAdmin}
	settlementRoles := []string{auth.RoleService, auth.RoleAdmin}
	transferRoles := []string{auth.RolePlayer, auth.RoleService, auth.RolePayoutService, auth.RoleAdmin}
	adminOnly := []string{auth.RoleAdmin}
	reconcileReadRoles := []string{auth.RoleAdmin, auth.RoleAuditor, auth.RoleReconciler}
	auditReadRoles := []string{auth.RoleAdmin, auth.RoleAuditor}

	// Rotas de cliente com menor privilégio por scope
	s.mux.HandleFunc("POST /v1/wallets", s.requireAccess(auth.ScopeWalletCreate, clientRoles, s.handleCreateWallet))
	s.mux.HandleFunc("GET /v1/owners/{owner_id}/wallet", s.requireAccess(auth.ScopeWalletRead, clientRoles, s.handleGetWalletByOwner))
	s.mux.HandleFunc("GET /v1/wallets/{wallet_id}", s.requireAccess(auth.ScopeWalletRead, clientRoles, s.handleGetWallet))
	s.mux.HandleFunc("GET /v1/wallets/{wallet_id}/entries", s.requireAccess(auth.ScopeWalletEntriesRead, clientRoles, s.handleListWalletEntries))

	s.mux.HandleFunc("POST /v1/transfers", s.requireAccess(auth.ScopeLedgerTransfer, transferRoles, s.handleTransfer))
	s.mux.HandleFunc("POST /v1/reservations", s.requireAccess(auth.ScopeReservationCreate, clientRoles, s.handleReserve))
	s.mux.HandleFunc("GET /v1/reservations/{reservation_id}", s.requireAccess(auth.ScopeReservationRead, clientRoles, s.handleGetReservation))
	s.mux.HandleFunc("POST /v1/reservations/{reservation_id}/capture", s.requireAccess(auth.ScopeReservationCapture, settlementRoles, s.handleCaptureReservation))
	s.mux.HandleFunc("POST /v1/reservations/{reservation_id}/release", s.requireAccess(auth.ScopeReservationRelease, settlementRoles, s.handleReleaseReservation))
	s.mux.HandleFunc("GET /v1/transactions/{transaction_id}", s.requireAccess(auth.ScopeLedgerTxRead, clientRoles, s.handleGetTransaction))

	// Rotas privilegiadas, reconciliação, auditoria e revogação de tokens
	s.mux.HandleFunc("POST /v1/grants", s.requireAccess(auth.ScopeAdminGrant, adminOnly, s.handleGrantCredits))
	s.mux.HandleFunc("POST /v1/transactions/{transaction_id}/reverse", s.requireAccess(auth.ScopeAdminReverse, adminOnly, s.handleReverseTransaction))
	s.mux.HandleFunc("POST /v1/reservations/expire", s.requireAccess(auth.ScopeAdminResvExpire, adminOnly, s.handleExpireReservations))
	s.mux.HandleFunc("POST /v1/reconciliations", s.requireAccess(auth.ScopeReconcileRun, []string{auth.RoleAdmin, auth.RoleReconciler}, s.handleRunReconciliation))
	s.mux.HandleFunc("GET /v1/reconciliations", s.requireAccess(auth.ScopeReconcileRead, reconcileReadRoles, s.handleListReconciliations))
	s.mux.HandleFunc("GET /v1/reconciliations/{run_id}", s.requireAccess(auth.ScopeReconcileRead, reconcileReadRoles, s.handleGetReconciliation))
	s.mux.HandleFunc("GET /v1/audit-events", s.requireAccess(auth.ScopeAuditRead, auditReadRoles, s.handleListAuditEvents))
	s.mux.HandleFunc("GET /v1/outbox-events", s.requireAccess(auth.ScopeOutboxRead, auditReadRoles, s.handleListOutboxEvents))
	s.mux.HandleFunc("POST /v1/auth/revocations", s.requireAccess(auth.ScopeAdminTokenRevoke, adminOnly, s.handleRevokeToken))
	if s.tel != nil && s.tel.MetricsHandler != nil {
		s.mux.Handle("GET /metrics", s.requireAccess(auth.ScopeMetricsRead, adminOnly, s.tel.MetricsHandler.ServeHTTP))
	}
}

func (s *Server) requireAccess(requiredScope string, allowedRoles []string, next http.HandlerFunc) http.HandlerFunc {
	return func(w http.ResponseWriter, r *http.Request) {
		if s.authCfg.AllowInsecureDev && s.authCfg.ClientAPIKey == "" && s.authCfg.AdminAPIKey == "" && !s.verifier.Enabled() {
			ctx := context.WithValue(r.Context(), principalContextKey, auth.Principal{
				Role:    auth.RoleAdmin,
				Subject: "dev-admin",
				Scopes:  auth.DefaultScopesForRole(auth.RoleAdmin),
			})
			next(w, r.WithContext(ctx))
			return
		}

		principal, ok := s.authenticateRequest(r)
		if !ok {
			writeError(w, http.StatusUnauthorized, "unauthorized", "valid API key or bearer token required")
			return
		}
		if s.authCfg.RevocationStore != nil && strings.TrimSpace(principal.TokenID) != "" {
			revoked, revErr := s.authCfg.RevocationStore.IsRevoked(r.Context(), principal.TokenID)
			if revErr != nil {
				writeError(w, http.StatusServiceUnavailable, "revocation_unavailable", "token revocation check unavailable")
				return
			}
			if revoked {
				writeError(w, http.StatusUnauthorized, "token_revoked", "token has been revoked")
				return
			}
		}
		if !slices.Contains(allowedRoles, principal.Role) {
			writeError(w, http.StatusForbidden, "forbidden", "role privileges insufficient for route")
			return
		}
		if principal.Role == auth.RolePayoutService && !(r.Method == http.MethodPost && r.URL.Path == "/v1/transfers") {
			writeError(w, http.StatusForbidden, "forbidden", "payout_service is restricted to POST /v1/transfers")
			return
		}
		effScope := requiredScope
		if principal.Role == auth.RolePayoutService {
			effScope = auth.ScopeLedgerPayout
		}
		if (s.authCfg.EnforceScopes || len(principal.Scopes) > 0) && !auth.HasScope(principal.Scopes, effScope) {
			writeError(w, http.StatusForbidden, "insufficient_scope", "required scope missing: "+effScope)
			return
		}

		ctx := context.WithValue(r.Context(), principalContextKey, principal)
		next(w, r.WithContext(ctx))
	}
}

func nonEmptyHeaderValues(headers []string) []string {
	var out []string
	for _, raw := range headers {
		if trimmed := strings.TrimSpace(raw); trimmed != "" {
			out = append(out, trimmed)
		}
	}
	return out
}

func (s *Server) authenticateRequest(r *http.Request) (auth.Principal, bool) {
	apiKeys := nonEmptyHeaderValues(r.Header.Values("X-API-Key"))
	authzValues := nonEmptyHeaderValues(r.Header.Values("Authorization"))
	if len(apiKeys) > 1 || len(authzValues) > 1 {
		return auth.Principal{}, false
	}
	var apiKey string
	if len(apiKeys) == 1 {
		apiKey = apiKeys[0]
	}
	bearer := extractBearerTokenValues(authzValues)
	// Fail-closed: impede que X-API-Key ou cabeçalhos duplicados sobreponham Bearer JWT.
	if apiKey != "" && bearer != "" {
		return auth.Principal{}, false
	}
	if apiKey != "" {
		return s.matchAPIKey(apiKey)
	}
	if bearer == "" {
		return auth.Principal{}, false
	}
	if p, ok := s.matchAPIKey(bearer); ok {
		return p, true
	}
	if s.verifier.Enabled() {
		p, err := s.verifier.Verify(bearer)
		if err == nil {
			return p, true
		}
	}
	return auth.Principal{}, false
}

func (s *Server) matchAPIKey(candidate string) (auth.Principal, bool) {
	if s.authCfg.AdminAPIKey != "" && constantTimeEquals(candidate, s.authCfg.AdminAPIKey) {
		return auth.Principal{Role: auth.RoleAdmin, Subject: "admin-api-key", Scopes: auth.DefaultScopesForRole(auth.RoleAdmin)}, true
	}
	if s.authCfg.PayoutAPIKey != "" && constantTimeEquals(candidate, s.authCfg.PayoutAPIKey) {
		return auth.Principal{Role: auth.RolePayoutService, Subject: "payout-api-key", Scopes: auth.DefaultScopesForRole(auth.RolePayoutService)}, true
	}
	if s.authCfg.ClientAPIKey != "" && constantTimeEquals(candidate, s.authCfg.ClientAPIKey) {
		return auth.Principal{Role: auth.RoleService, Subject: "client-api-key", Scopes: auth.DefaultScopesForRole(auth.RoleService)}, true
	}
	return auth.Principal{}, false
}

func extractBearerTokenValues(authzValues []string) string {
	if len(authzValues) != 1 {
		return ""
	}
	authz := authzValues[0]
	if len(authz) > 7 && strings.EqualFold(authz[:7], "Bearer ") {
		return strings.TrimSpace(authz[7:])
	}
	return ""
}

func constantTimeEquals(a, b string) bool {
	if len(a) != len(b) || len(a) == 0 {
		return false
	}
	return subtle.ConstantTimeCompare([]byte(a), []byte(b)) == 1
}

func (s *Server) withObservability(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		start := time.Now()
		w.Header().Set("X-Content-Type-Options", "nosniff")
		w.Header().Set("X-Frame-Options", "DENY")
		w.Header().Set("Cache-Control", "no-store")

		ctx := r.Context()
		if s.tel != nil && s.tel.Tracer != nil {
			spanCtx, span := s.tel.Tracer.Start(ctx, "http.request")
			span.SetAttributes(attribute.String("http.request.method", r.Method))
			ctx = spanCtx
			defer span.End()
		}

		sw := &statusWriter{ResponseWriter: w, status: http.StatusOK}
		next.ServeHTTP(sw, r.WithContext(ctx))

		s.logger.InfoContext(ctx, "http_request",
			"method", r.Method,
			"path", r.URL.Path,
			"status", sw.status,
			"duration_ms", time.Since(start).Milliseconds(),
		)
	})
}

type statusWriter struct {
	http.ResponseWriter
	status int
}

func (w *statusWriter) WriteHeader(code int) {
	w.status = code
	w.ResponseWriter.WriteHeader(code)
}

func (s *Server) handleHealthz(w http.ResponseWriter, _ *http.Request) {
	writeJSON(w, http.StatusOK, map[string]string{"status": "ok"})
}

func (s *Server) handleReadyz(w http.ResponseWriter, r *http.Request) {
	timeout := s.readyzTimeout
	if timeout <= 0 {
		timeout = 500 * time.Millisecond
	}
	ctx, cancel := context.WithTimeout(r.Context(), timeout)
	defer cancel()

	if err := s.pool.Ping(ctx); err != nil {
		writeJSON(w, http.StatusServiceUnavailable, map[string]string{
			"status":   "unavailable",
			"postgres": "down",
		})
		return
	}

	redisState := "disabled"
	if s.cache != nil {
		if err := s.cache.Ping(ctx); err != nil {
			redisState = "degraded"
		} else {
			redisState = "up"
		}
	}

	writeJSON(w, http.StatusOK, map[string]string{
		"status":   "ready",
		"postgres": "up",
		"redis":    redisState,
	})
}

func (s *Server) handleOpenAPI(w http.ResponseWriter, _ *http.Request) {
	w.Header().Set("Content-Type", "application/yaml; charset=utf-8")
	w.WriteHeader(http.StatusOK)
	_, _ = w.Write(api.OpenAPISpec)
}

func (s *Server) handleCreateWallet(w http.ResponseWriter, r *http.Request) {
	var body struct {
		OwnerID  string         `json:"owner_id"`
		Currency string         `json:"currency"`
		Metadata map[string]any `json:"metadata"`
	}
	if err := decodeStrictJSON(w, r, &body, false); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid JSON request body")
		return
	}
	if !validateHTTPInputs(w, r, body.OwnerID, body.Currency, "", "", body.Metadata) {
		return
	}
	res, err := s.svc.CreateWallet(r.Context(), ledger.CreateWalletRequest{
		OwnerID:        body.OwnerID,
		Currency:       body.Currency,
		Metadata:       body.Metadata,
		IdempotencyKey: r.Header.Get("Idempotency-Key"),
		Actor:          actorFromRequest(r),
	})
	if err != nil {
		writeDomainError(w, err)
		return
	}
	writeIdempotentJSON(w, http.StatusCreated, res)
}

func (s *Server) handleGetWallet(w http.ResponseWriter, r *http.Request) {
	id, err := parseUUIDParam(r, "wallet_id")
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid_wallet_id", "invalid wallet_id UUID")
		return
	}
	wallet, err := s.svc.GetWalletForActor(r.Context(), id, actorFromRequest(r))
	if err != nil {
		writeDomainError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, wallet)
}

func (s *Server) handleGetWalletByOwner(w http.ResponseWriter, r *http.Request) {
	ownerID := r.PathValue("owner_id")
	if vals, ok := r.URL.Query()["currency"]; ok && len(vals) != 1 {
		writeError(w, http.StatusBadRequest, "invalid_currency", "currency must not repeat")
		return
	}
	currency := r.URL.Query().Get("currency")
	if !validateHTTPInputs(w, r, ownerID, currency, "", "", nil) {
		return
	}
	wallet, err := s.svc.GetWalletByOwnerForActor(r.Context(), ownerID, currency, actorFromRequest(r))
	if err != nil {
		writeDomainError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, wallet)
}

func (s *Server) handleListWalletEntries(w http.ResponseWriter, r *http.Request) {
	id, err := parseUUIDParam(r, "wallet_id")
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid_wallet_id", "invalid wallet_id UUID")
		return
	}
	var cursor *int64
	if vals, ok := r.URL.Query()["cursor"]; ok {
		if len(vals) != 1 || vals[0] == "" {
			writeError(w, http.StatusBadRequest, "invalid_cursor", "cursor must be a single positive integer")
			return
		}
		v, err := strconv.ParseInt(vals[0], 10, 64)
		if err != nil || v <= 0 {
			writeError(w, http.StatusBadRequest, "invalid_cursor", "cursor must be a positive integer")
			return
		}
		cursor = &v
	}
	limit, ok := parseLimitStrict(w, r, 50, maxQueryLimit)
	if !ok {
		return
	}
	page, err := s.svc.ListWalletEntriesForActor(r.Context(), id, cursor, limit, actorFromRequest(r))
	if err != nil {
		writeDomainError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, page)
}

func (s *Server) handleGrantCredits(w http.ResponseWriter, r *http.Request) {
	var body struct {
		WalletID    uuid.UUID      `json:"wallet_id"`
		Amount      int64          `json:"amount"`
		ReferenceID string         `json:"reference_id"`
		Description string         `json:"description"`
		Metadata    map[string]any `json:"metadata"`
	}
	if err := decodeStrictJSON(w, r, &body, false); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid JSON request body")
		return
	}
	if !validateHTTPInputs(w, r, "", "", body.ReferenceID, body.Description, body.Metadata) {
		return
	}
	res, err := s.svc.GrantCredits(r.Context(), ledger.GrantCreditsRequest{
		WalletID:       body.WalletID,
		Amount:         body.Amount,
		ReferenceID:    body.ReferenceID,
		Description:    body.Description,
		Metadata:       body.Metadata,
		IdempotencyKey: r.Header.Get("Idempotency-Key"),
		Actor:          actorFromRequest(r),
	})
	if err != nil {
		writeDomainError(w, err)
		return
	}
	writeIdempotentJSON(w, http.StatusCreated, res)
}

func (s *Server) handleTransfer(w http.ResponseWriter, r *http.Request) {
	var body struct {
		FromWalletID uuid.UUID      `json:"from_wallet_id"`
		ToWalletID   uuid.UUID      `json:"to_wallet_id"`
		Amount       int64          `json:"amount"`
		Currency     string         `json:"currency"`
		ReferenceID  string         `json:"reference_id"`
		Description  string         `json:"description"`
		Metadata     map[string]any `json:"metadata"`
	}
	if err := decodeStrictJSON(w, r, &body, false); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid JSON request body")
		return
	}
	if !validateHTTPInputs(w, r, "", body.Currency, body.ReferenceID, body.Description, body.Metadata) {
		return
	}
	res, err := s.svc.Transfer(r.Context(), ledger.TransferRequest{
		FromWalletID:   body.FromWalletID,
		ToWalletID:     body.ToWalletID,
		Amount:         body.Amount,
		Currency:       body.Currency,
		ReferenceID:    body.ReferenceID,
		Description:    body.Description,
		Metadata:       body.Metadata,
		IdempotencyKey: r.Header.Get("Idempotency-Key"),
		Actor:          actorFromRequest(r),
	})
	if err != nil {
		writeDomainError(w, err)
		return
	}
	writeIdempotentJSON(w, http.StatusCreated, res)
}

func (s *Server) handleReserve(w http.ResponseWriter, r *http.Request) {
	var body struct {
		SourceWalletID      uuid.UUID      `json:"source_wallet_id"`
		DestinationWalletID uuid.UUID      `json:"destination_wallet_id"`
		Amount              int64          `json:"amount"`
		Currency            string         `json:"currency"`
		ReferenceID         string         `json:"reference_id"`
		TTLSeconds          int64          `json:"ttl_seconds"`
		Metadata            map[string]any `json:"metadata"`
	}
	if err := decodeStrictJSON(w, r, &body, false); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid JSON request body")
		return
	}
	if !validateHTTPInputs(w, r, "", body.Currency, body.ReferenceID, "", body.Metadata) {
		return
	}
	res, err := s.svc.Reserve(r.Context(), ledger.ReserveRequest{
		SourceWalletID:      body.SourceWalletID,
		DestinationWalletID: body.DestinationWalletID,
		Amount:              body.Amount,
		Currency:            body.Currency,
		ReferenceID:         body.ReferenceID,
		TTLSeconds:          body.TTLSeconds,
		Metadata:            body.Metadata,
		IdempotencyKey:      r.Header.Get("Idempotency-Key"),
		Actor:               actorFromRequest(r),
	})
	if err != nil {
		writeDomainError(w, err)
		return
	}
	writeIdempotentJSON(w, http.StatusCreated, res)
}

func (s *Server) handleGetReservation(w http.ResponseWriter, r *http.Request) {
	id, err := parseUUIDParam(r, "reservation_id")
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid_reservation_id", "invalid reservation_id UUID")
		return
	}
	res, err := s.svc.GetReservationForActor(r.Context(), id, actorFromRequest(r))
	if err != nil {
		writeDomainError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, res)
}

func (s *Server) handleCaptureReservation(w http.ResponseWriter, r *http.Request) {
	id, err := parseUUIDParam(r, "reservation_id")
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid_reservation_id", "invalid reservation_id UUID")
		return
	}
	var body struct {
		Amount      *int64         `json:"amount"`
		Description string         `json:"description"`
		Metadata    map[string]any `json:"metadata"`
	}
	if err := decodeStrictJSON(w, r, &body, true); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid JSON request body")
		return
	}
	if !validateHTTPInputs(w, r, "", "", "", body.Description, body.Metadata) {
		return
	}
	res, err := s.svc.CaptureReservation(r.Context(), ledger.CaptureReservationRequest{
		ReservationID:  id,
		Amount:         body.Amount,
		Description:    body.Description,
		Metadata:       body.Metadata,
		IdempotencyKey: r.Header.Get("Idempotency-Key"),
		Actor:          actorFromRequest(r),
	})
	if err != nil {
		writeDomainError(w, err)
		return
	}
	writeIdempotentJSON(w, http.StatusOK, res)
}

func (s *Server) handleReleaseReservation(w http.ResponseWriter, r *http.Request) {
	id, err := parseUUIDParam(r, "reservation_id")
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid_reservation_id", "invalid reservation_id UUID")
		return
	}
	var body struct {
		Reason   string         `json:"reason"`
		Metadata map[string]any `json:"metadata"`
	}
	if err := decodeStrictJSON(w, r, &body, true); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid JSON request body")
		return
	}
	if !validateHTTPInputs(w, r, "", "", "", body.Reason, body.Metadata) {
		return
	}
	res, err := s.svc.ReleaseReservation(r.Context(), ledger.ReleaseReservationRequest{
		ReservationID:  id,
		Reason:         body.Reason,
		Metadata:       body.Metadata,
		IdempotencyKey: r.Header.Get("Idempotency-Key"),
		Actor:          actorFromRequest(r),
	})
	if err != nil {
		writeDomainError(w, err)
		return
	}
	writeIdempotentJSON(w, http.StatusOK, res)
}

func (s *Server) handleExpireReservations(w http.ResponseWriter, r *http.Request) {
	limit, ok := parseLimitStrict(w, r, 100, maxExpireLimit)
	if !ok {
		return
	}
	n, err := s.svc.ExpireReservations(r.Context(), limit)
	if err != nil {
		writeDomainError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]int{"expired_count": n})
}

func (s *Server) handleGetTransaction(w http.ResponseWriter, r *http.Request) {
	id, err := parseUUIDParam(r, "transaction_id")
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid_transaction_id", "invalid transaction_id UUID")
		return
	}
	tx, err := s.svc.GetTransactionForActor(r.Context(), id, actorFromRequest(r))
	if err != nil {
		writeDomainError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, tx)
}

func (s *Server) handleReverseTransaction(w http.ResponseWriter, r *http.Request) {
	id, err := parseUUIDParam(r, "transaction_id")
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid_transaction_id", "invalid transaction_id UUID")
		return
	}
	var body struct {
		Reason   string         `json:"reason"`
		Metadata map[string]any `json:"metadata"`
	}
	if err := decodeStrictJSON(w, r, &body, true); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid JSON request body")
		return
	}
	if !validateHTTPInputs(w, r, "", "", "", body.Reason, body.Metadata) {
		return
	}
	res, err := s.svc.ReverseTransaction(r.Context(), ledger.ReverseTransactionRequest{
		TransactionID:  id,
		Reason:         body.Reason,
		Metadata:       body.Metadata,
		IdempotencyKey: r.Header.Get("Idempotency-Key"),
		Actor:          actorFromRequest(r),
	})
	if err != nil {
		writeDomainError(w, err)
		return
	}
	writeIdempotentJSON(w, http.StatusCreated, res)
}

func (s *Server) handleRunReconciliation(w http.ResponseWriter, r *http.Request) {
	rep, err := s.svc.RunReconciliation(r.Context(), actorFromRequest(r))
	if err != nil {
		writeDomainError(w, err)
		return
	}
	writeJSON(w, http.StatusCreated, rep)
}

func (s *Server) handleListReconciliations(w http.ResponseWriter, r *http.Request) {
	limit, ok := parseLimitStrict(w, r, 20, maxQueryLimit)
	if !ok {
		return
	}
	runs, err := s.svc.ListReconciliationRuns(r.Context(), limit)
	if err != nil {
		writeDomainError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": runs})
}

func (s *Server) handleGetReconciliation(w http.ResponseWriter, r *http.Request) {
	id, err := parseUUIDParam(r, "run_id")
	if err != nil {
		writeError(w, http.StatusBadRequest, "invalid_run_id", "invalid run_id UUID")
		return
	}
	rep, err := s.svc.GetReconciliationRun(r.Context(), id)
	if err != nil {
		writeDomainError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, rep)
}

func (s *Server) handleListAuditEvents(w http.ResponseWriter, r *http.Request) {
	var entityID string
	if vals, exists := r.URL.Query()["entity_id"]; exists {
		if len(vals) != 1 {
			writeError(w, http.StatusBadRequest, "invalid_input", "entity_id must not repeat")
			return
		}
		entityID = vals[0]
		if entityID != "" {
			if err := validateCleanString("entity_id", entityID, maxIdentifierRunes, false); err != nil {
				writeError(w, http.StatusBadRequest, "invalid_input", err.Error())
				return
			}
		}
	}
	limit, ok := parseLimitStrict(w, r, 50, maxQueryLimit)
	if !ok {
		return
	}
	items, err := s.svc.ListAuditEvents(r.Context(), entityID, limit)
	if err != nil {
		writeDomainError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items})
}

func (s *Server) handleListOutboxEvents(w http.ResponseWriter, r *http.Request) {
	limit, ok := parseLimitStrict(w, r, 50, maxQueryLimit)
	if !ok {
		return
	}
	items, err := s.svc.ListOutboxEvents(r.Context(), limit)
	if err != nil {
		writeDomainError(w, err)
		return
	}
	writeJSON(w, http.StatusOK, map[string]any{"items": items})
}

func (s *Server) handleRevokeToken(w http.ResponseWriter, r *http.Request) {
	if s.authCfg.RevocationStore == nil {
		writeError(w, http.StatusServiceUnavailable, "revocation_unavailable", "revocation store not configured")
		return
	}
	var body struct {
		JTI       string     `json:"jti"`
		Subject   string     `json:"subject"`
		Reason    string     `json:"reason"`
		ExpiresAt *time.Time `json:"expires_at"`
	}
	if err := decodeStrictJSON(w, r, &body, false); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_json", "invalid JSON request body")
		return
	}
	jti := strings.TrimSpace(body.JTI)
	if err := validateCleanString("jti", jti, 128, true); err != nil {
		writeError(w, http.StatusBadRequest, "invalid_input", err.Error())
		return
	}
	if body.Subject != "" {
		if err := validateCleanString("subject", body.Subject, maxIdentifierRunes, false); err != nil {
			writeError(w, http.StatusBadRequest, "invalid_input", err.Error())
			return
		}
	}
	if body.Reason != "" {
		if err := validateCleanString("reason", body.Reason, maxTextRunes, false); err != nil {
			writeError(w, http.StatusBadRequest, "invalid_input", err.Error())
			return
		}
	}
	var exp time.Time
	if body.ExpiresAt != nil {
		exp = *body.ExpiresAt
	}
	actor := actorFromRequest(r)
	if err := s.authCfg.RevocationStore.Revoke(r.Context(), auth.RevocationRecord{
		JTI: jti, Subject: body.Subject, Reason: body.Reason, RevokedBy: actor.ID, ExpiresAt: exp,
	}); err != nil {
		writeError(w, http.StatusServiceUnavailable, "revocation_unavailable", "failed to persist token revocation")
		return
	}
	writeJSON(w, http.StatusCreated, map[string]string{"status": "revoked", "jti": jti})
}

func decodeStrictJSON(w http.ResponseWriter, r *http.Request, dst any, allowEmpty bool) error {
	r.Body = http.MaxBytesReader(w, r.Body, maxRequestBodyBytes)
	raw, err := io.ReadAll(r.Body)
	if err != nil {
		return err
	}
	if len(bytes.TrimSpace(raw)) == 0 {
		if allowEmpty {
			return nil
		}
		return errors.New("empty JSON body")
	}
	if err := rejectMalformedJSONText(raw); err != nil {
		return err
	}
	dec := json.NewDecoder(bytes.NewReader(raw))
	dec.DisallowUnknownFields()
	if err := dec.Decode(dst); err != nil {
		return err
	}
	if dec.More() {
		return errors.New("unexpected trailing JSON tokens")
	}
	var extra any
	if err := dec.Decode(&extra); err != io.EOF {
		return errors.New("unexpected trailing data after JSON body")
	}
	return nil
}

func parseUUIDParam(r *http.Request, name string) (uuid.UUID, error) {
	return uuid.Parse(strings.TrimSpace(r.PathValue(name)))
}

func parseLimitStrict(w http.ResponseWriter, r *http.Request, def, maxVal int32) (int32, bool) {
	vals, exists := r.URL.Query()["limit"]
	if !exists {
		return def, true
	}
	if len(vals) != 1 || strings.TrimSpace(vals[0]) == "" {
		writeError(w, http.StatusBadRequest, "invalid_limit", "limit must be a single positive integer")
		return 0, false
	}
	v, err := strconv.ParseInt(vals[0], 10, 32)
	if err != nil || v < 1 || int32(v) > maxVal {
		writeError(w, http.StatusBadRequest, "invalid_limit", "limit must be an integer between 1 and "+strconv.Itoa(int(maxVal)))
		return 0, false
	}
	return int32(v), true
}

func actorFromRequest(r *http.Request) ledger.Actor {
	principal, _ := r.Context().Value(principalContextKey).(auth.Principal)
	role := principal.Role
	if role == "" {
		role = auth.RoleService
	}
	clean := sanitizeActorID(strings.TrimSpace(principal.Subject))
	if clean == "" {
		clean = "authenticated"
	}
	return ledger.Actor{Type: role, ID: clean}
}

func sanitizeActorID(s string) string {
	if s == "" {
		return ""
	}
	var b strings.Builder
	for i := 0; i < len(s) && b.Len() < 64; i++ {
		c := s[i]
		if (c >= 'a' && c <= 'z') || (c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9') || c == '.' || c == '_' || c == ':' || c == '-' {
			b.WriteByte(c)
		}
	}
	return b.String()
}

func writeIdempotentJSON[T any](w http.ResponseWriter, status int, res ledger.IdempotentResult[T]) {
	if res.Replayed {
		w.Header().Set("Idempotent-Replay", "true")
	}
	writeJSON(w, status, res.Value)
}

func writeDomainError(w http.ResponseWriter, err error) {
	switch {
	case errors.Is(err, domain.ErrInvalidAmount), errors.Is(err, domain.ErrInvalidInput),
		errors.Is(err, domain.ErrCurrencyMismatch), errors.Is(err, domain.ErrSameWallet),
		errors.Is(err, domain.ErrIdempotencyKeyRequired), errors.Is(err, domain.ErrCaptureExceedsReserve):
		writeError(w, http.StatusBadRequest, telemetry.ClassifyError(err), err.Error())
	case errors.Is(err, domain.ErrSystemAccountForbidden), errors.Is(err, domain.ErrUnauthorizedOwnership):
		writeError(w, http.StatusForbidden, "forbidden", err.Error())
	case errors.Is(err, domain.ErrWalletNotFound), errors.Is(err, domain.ErrTransactionNotFound),
		errors.Is(err, domain.ErrReservationNotFound):
		writeError(w, http.StatusNotFound, telemetry.ClassifyError(err), err.Error())
	case errors.Is(err, domain.ErrIdempotencyConflict), errors.Is(err, domain.ErrIdempotencyInProgress),
		errors.Is(err, domain.ErrWalletAlreadyExists), errors.Is(err, domain.ErrAlreadyReversed),
		errors.Is(err, domain.ErrCannotReverseReversal), errors.Is(err, domain.ErrReservationNotPending),
		errors.Is(err, domain.ErrReservationExpired), errors.Is(err, domain.ErrAccountFrozen):
		writeError(w, http.StatusConflict, telemetry.ClassifyError(err), err.Error())
	case errors.Is(err, domain.ErrInsufficientFunds), errors.Is(err, domain.ErrUnbalancedEntries),
		errors.Is(err, domain.ErrOverflow):
		writeError(w, http.StatusUnprocessableEntity, telemetry.ClassifyError(err), err.Error())
	case errors.Is(err, domain.ErrBackpressure):
		writeError(w, http.StatusServiceUnavailable, "backpressure", err.Error())
	default:
		writeError(w, http.StatusInternalServerError, "internal", "internal server error")
	}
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
