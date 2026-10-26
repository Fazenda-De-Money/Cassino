package wallet

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"
)

var (
	ErrRemoteInsufficientFunds  = errors.New("mission01-wallet: insufficient available balance")
	ErrRemoteConflict           = errors.New("mission01-wallet: conflict or idempotency mismatch")
	ErrRemoteReservationExpired = errors.New("mission01-wallet: reservation expired")
	ErrRemoteNotFound           = errors.New("mission01-wallet: wallet or reservation not found")
	ErrRemoteUnauthorized       = errors.New("mission01-wallet: unauthorized API key")
	ErrRemoteForbidden          = errors.New("mission01-wallet: forbidden operation")
	ErrRemoteUnavailable        = errors.New("mission01-wallet: service unavailable")
	ErrRemoteInvalidResponse    = errors.New("mission01-wallet: invalid or empty response payload")
	ErrNonLoopbackURL           = errors.New("mission01-wallet: non-loopback Financial Core URL rejected")
)

type (
	bearerCtxKeyType struct{}
	walletAuthMode   uint8
)

const (
	walletAuthService walletAuthMode = iota
	walletAuthPlayerOrService
	walletAuthPayout

	maxWalletCacheEntries = 10_000
)

var playerBearerCtxKey = bearerCtxKeyType{}

// WithPlayerBearerToken anexa o JWT HS256 do jogador ao context para propagação segura ao Financial Core.
func WithPlayerBearerToken(ctx context.Context, token string) context.Context {
	trimmed := strings.TrimSpace(token)
	if trimmed == "" {
		return ctx
	}
	return context.WithValue(ctx, playerBearerCtxKey, trimmed)
}

func playerBearerFromContext(ctx context.Context) string {
	if ctx == nil {
		return ""
	}
	v, _ := ctx.Value(playerBearerCtxKey).(string)
	return v
}

// Mission01Config configura a comunicação HTTP com o Financial Core (Missão 01).
type Mission01Config struct {
	BaseURL          string
	APIKey           string
	PayoutAPIKey     string
	Currency         string
	HouseOwnerID     string
	ActorID          string
	Timeout          time.Duration
	MaxGETRetries    int
	AllowNonLoopback bool
	HTTPClient       *http.Client
}

// Mission01HTTPAdapter integra o Game Engine ao servidor REST do Financial Core (/v1/*).
type Mission01HTTPAdapter struct {
	baseURL       string
	apiKey        string
	payoutAPIKey  string
	currency      string
	houseOwnerID  string
	maxGETRetries int
	httpClient    *http.Client
	initErr       error
	mu            sync.RWMutex
	walletIDCache map[string]string
}

func validateBaseURL(raw string, allowNonLoopback bool) (string, error) {
	u, err := url.Parse(strings.TrimRight(strings.TrimSpace(raw), "/"))
	if err != nil || (u.Scheme != "http" && u.Scheme != "https") || u.Host == "" {
		return "", fmt.Errorf("%w: invalid base URL %q", ErrInvalidWalletRequest, raw)
	}
	if !allowNonLoopback {
		host := u.Hostname()
		if host != "localhost" && host != "127.0.0.1" && host != "::1" {
			ip := net.ParseIP(host)
			if ip == nil || !ip.IsLoopback() {
				return "", fmt.Errorf("%w: host %q", ErrNonLoopbackURL, host)
			}
		}
	}
	return u.String(), nil
}

// NewMission01HTTPAdapterWithConfig valida a configuração e instancia o adaptador HTTP do Financial Core.
func NewMission01HTTPAdapterWithConfig(cfg Mission01Config) (*Mission01HTTPAdapter, error) {
	base, err := validateBaseURL(cfg.BaseURL, cfg.AllowNonLoopback)
	if err != nil {
		return nil, err
	}
	noRedirect := func(_ *http.Request, _ []*http.Request) error {
		return http.ErrUseLastResponse
	}
	timeout := cfg.Timeout
	if timeout <= 0 {
		timeout = 5 * time.Second
	}
	var resolvedClient *http.Client
	if cfg.HTTPClient == nil {
		resolvedClient = &http.Client{
			Timeout:       timeout,
			CheckRedirect: noRedirect,
		}
	} else {
		cp := *cfg.HTTPClient
		if cp.Timeout == 0 {
			cp.Timeout = timeout
		}
		if cp.CheckRedirect == nil {
			cp.CheckRedirect = noRedirect
		}
		resolvedClient = &cp
	}

	currency := cfg.Currency
	if currency == "" {
		currency = "FCRED"
	}
	houseOwner := cfg.HouseOwnerID
	if houseOwner == "" {
		houseOwner = "system:house"
	}
	payoutKey := cfg.PayoutAPIKey
	if payoutKey == "" {
		payoutKey = cfg.APIKey
	}
	retries := cfg.MaxGETRetries
	if retries < 0 {
		retries = 0
	}

	return &Mission01HTTPAdapter{
		baseURL:       base,
		apiKey:        cfg.APIKey,
		payoutAPIKey:  payoutKey,
		currency:      currency,
		houseOwnerID:  houseOwner,
		maxGETRetries: retries,
		httpClient:    resolvedClient,
		walletIDCache: make(map[string]string),
	}, nil
}

// NewMission01HTTPAdapter mantém compatibilidade com o construtor simples usando loopback padrão.
func NewMission01HTTPAdapter(baseURL string, client *http.Client) *Mission01HTTPAdapter {
	a, err := NewMission01HTTPAdapterWithConfig(Mission01Config{
		BaseURL:       baseURL,
		MaxGETRetries: 1,
		HTTPClient:    client,
	})
	if err != nil {
		return &Mission01HTTPAdapter{
			initErr:       err,
			walletIDCache: make(map[string]string),
		}
	}
	return a
}

func validateRemotePlayerID(playerID string) error {
	if playerID == "" || strings.TrimSpace(playerID) != playerID || strings.HasPrefix(playerID, "system:") {
		return fmt.Errorf("%w: valid non-system player_id required", ErrInvalidWalletRequest)
	}
	return nil
}

func (m *Mission01HTTPAdapter) getWalletByOwner(ctx context.Context, ownerID string) (FinancialCoreWalletDTO, error) {
	if m.initErr != nil {
		return FinancialCoreWalletDTO{}, m.initErr
	}
	authMode := walletAuthPlayerOrService
	if ownerID == m.houseOwnerID {
		authMode = walletAuthService
	}
	u := fmt.Sprintf("%s/v1/owners/%s/wallet?currency=%s", m.baseURL, url.PathEscape(ownerID), url.QueryEscape(m.currency))
	var dto FinancialCoreWalletDTO
	if _, err := m.doGETWithRetry(ctx, u, authMode, &dto); err != nil {
		return FinancialCoreWalletDTO{}, err
	}
	if dto.ID == "" {
		return FinancialCoreWalletDTO{}, fmt.Errorf("%w: wallet id missing for %s", ErrRemoteInvalidResponse, ownerID)
	}
	m.mu.Lock()
	if len(m.walletIDCache) >= maxWalletCacheEntries {
		houseCached := m.walletIDCache[m.houseOwnerID]
		m.walletIDCache = make(map[string]string, 64)
		if houseCached != "" {
			m.walletIDCache[m.houseOwnerID] = houseCached
		}
	}
	m.walletIDCache[ownerID] = dto.ID
	m.mu.Unlock()
	return dto, nil
}

func (m *Mission01HTTPAdapter) resolveWalletID(ctx context.Context, ownerID string) (string, error) {
	m.mu.RLock()
	id, ok := m.walletIDCache[ownerID]
	m.mu.RUnlock()
	if ok && id != "" {
		return id, nil
	}
	dto, err := m.getWalletByOwner(ctx, ownerID)
	if err != nil {
		return "", err
	}
	return dto.ID, nil
}

func (m *Mission01HTTPAdapter) Reserve(ctx context.Context, req ReserveRequest) (Receipt, error) {
	if m.initErr != nil {
		return Receipt{}, m.initErr
	}
	if req.IdempotencyKey == "" || req.RoundID == "" || req.Amount <= 0 {
		return Receipt{}, fmt.Errorf("%w: idempotency_key, round_id and positive amount required", ErrInvalidWalletRequest)
	}
	if err := validateRemotePlayerID(req.PlayerID); err != nil {
		return Receipt{}, err
	}

	srcID, err := m.resolveWalletID(ctx, req.PlayerID)
	if err != nil {
		return Receipt{}, err
	}
	dstID, err := m.resolveWalletID(ctx, m.houseOwnerID)
	if err != nil {
		return Receipt{}, err
	}

	body := FinancialCoreReserveBody{
		SourceWalletID:      srcID,
		DestinationWalletID: dstID,
		Amount:              req.Amount,
		Currency:            m.currency,
		ReferenceID:         req.RoundID,
		TTLSeconds:          300,
	}
	httpReq, err := m.newJSONRequest(ctx, http.MethodPost, "/v1/reservations", req.IdempotencyKey, walletAuthPlayerOrService, body)
	if err != nil {
		return Receipt{}, err
	}
	var res FinancialCoreReservationDTO
	replayed, err := m.doJSON(httpReq, &res)
	if err != nil {
		return Receipt{}, err
	}
	if res.ID == "" {
		return Receipt{}, fmt.Errorf("%w: reservation id missing", ErrRemoteInvalidResponse)
	}
	return Receipt{
		OperationID:   req.IdempotencyKey,
		ReservationID: res.ID,
		Replayed:      replayed,
	}, nil
}

func (m *Mission01HTTPAdapter) Settle(ctx context.Context, req SettleRequest) (Receipt, error) {
	if m.initErr != nil {
		return Receipt{}, m.initErr
	}
	if req.IdempotencyKey == "" || req.RoundID == "" || req.Stake <= 0 || req.Payout < 0 {
		return Receipt{}, fmt.Errorf("%w: valid settle parameters required", ErrInvalidWalletRequest)
	}
	if err := validateRemotePlayerID(req.PlayerID); err != nil {
		return Receipt{}, err
	}
	if req.ReservationID == "" {
		return Receipt{}, ErrReservationIDRequired
	}

	captureKey := req.IdempotencyKey + ":capture"
	capReq, err := m.newJSONRequest(ctx, http.MethodPost, "/v1/reservations/"+url.PathEscape(req.ReservationID)+"/capture", captureKey, walletAuthPlayerOrService, FinancialCoreCaptureBody{
		Amount:      &req.Stake,
		Description: "game round stake capture " + req.RoundID,
	})
	if err != nil {
		return Receipt{}, err
	}
	var capRes FinancialCoreReservationDTO
	capReplayed, err := m.doJSON(capReq, &capRes)
	if err != nil {
		return Receipt{}, err
	}

	if req.Payout == 0 {
		return Receipt{
			OperationID:   captureKey,
			ReservationID: capRes.ID,
			Replayed:      capReplayed,
		}, nil
	}

	houseID, err := m.resolveWalletID(ctx, m.houseOwnerID)
	if err != nil {
		return Receipt{}, err
	}
	playerID, err := m.resolveWalletID(ctx, req.PlayerID)
	if err != nil {
		return Receipt{}, err
	}
	payoutKey := req.IdempotencyKey + ":payout"
	txReq, err := m.newJSONRequest(ctx, http.MethodPost, "/v1/transfers", payoutKey, walletAuthPayout, FinancialCoreTransferBody{
		FromWalletID: houseID,
		ToWalletID:   playerID,
		Amount:       req.Payout,
		Currency:     m.currency,
		ReferenceID:  req.RoundID,
		Description:  "game round payout " + req.RoundID,
	})
	if err != nil {
		return Receipt{}, err
	}
	var txRes FinancialCoreTransferDTO
	txReplayed, err := m.doJSON(txReq, &txRes)
	if err != nil {
		return Receipt{}, err
	}
	if txRes.ID == "" {
		return Receipt{}, fmt.Errorf("%w: transfer id missing", ErrRemoteInvalidResponse)
	}
	return Receipt{
		OperationID:   txRes.ID,
		ReservationID: capRes.ID,
		Replayed:      capReplayed && txReplayed,
	}, nil
}

func (m *Mission01HTTPAdapter) CancelReserve(ctx context.Context, req CancelRequest) (Receipt, error) {
	if m.initErr != nil {
		return Receipt{}, m.initErr
	}
	if req.IdempotencyKey == "" {
		return Receipt{}, fmt.Errorf("%w: idempotency_key required", ErrInvalidWalletRequest)
	}
	if err := validateRemotePlayerID(req.PlayerID); err != nil {
		return Receipt{}, err
	}
	if req.ReservationID == "" {
		return Receipt{}, ErrReservationIDRequired
	}

	relReq, err := m.newJSONRequest(ctx, http.MethodPost, "/v1/reservations/"+url.PathEscape(req.ReservationID)+"/release", req.IdempotencyKey, walletAuthPlayerOrService, FinancialCoreReleaseBody{
		Reason: req.Reason,
	})
	if err != nil {
		return Receipt{}, err
	}
	var relRes FinancialCoreReservationDTO
	replayed, err := m.doJSON(relReq, &relRes)
	if err != nil {
		return Receipt{}, err
	}
	return Receipt{
		OperationID:   req.IdempotencyKey,
		ReservationID: relRes.ID,
		Replayed:      replayed,
	}, nil
}

func (m *Mission01HTTPAdapter) GetReservation(ctx context.Context, reservationID string) (ReservationInfo, error) {
	if m.initErr != nil {
		return ReservationInfo{}, m.initErr
	}
	if strings.TrimSpace(reservationID) == "" {
		return ReservationInfo{}, ErrReservationIDRequired
	}
	u := fmt.Sprintf("%s/v1/reservations/%s", m.baseURL, url.PathEscape(reservationID))
	var dto FinancialCoreReservationDTO
	if _, err := m.doGETWithRetry(ctx, u, walletAuthService, &dto); err != nil {
		return ReservationInfo{}, err
	}
	if dto.ID == "" || dto.Status == "" {
		return ReservationInfo{}, fmt.Errorf("%w: reservation status missing", ErrRemoteInvalidResponse)
	}
	return ReservationInfo{
		ID:             dto.ID,
		ReferenceID:    dto.ReferenceID,
		Amount:         dto.Amount,
		CapturedAmount: dto.CapturedAmount,
		Currency:       dto.Currency,
		Status:         dto.Status,
	}, nil
}

func (m *Mission01HTTPAdapter) Balance(ctx context.Context, playerID string) (BalanceSnapshot, error) {
	if err := validateRemotePlayerID(playerID); err != nil {
		return BalanceSnapshot{}, err
	}
	dto, err := m.getWalletByOwner(ctx, playerID)
	if err != nil {
		return BalanceSnapshot{}, err
	}
	return BalanceSnapshot{
		PlayerID:  playerID,
		Currency:  dto.Currency,
		Available: dto.AvailableBalance,
		Reserved:  dto.ReservedBalance,
	}, nil
}

func (m *Mission01HTTPAdapter) HealthCheck(ctx context.Context) error {
	if m.initErr != nil {
		return m.initErr
	}
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, m.baseURL+"/readyz", nil)
	if err != nil {
		return err
	}
	var h FinancialCoreHealthDTO
	if _, err := m.doJSON(req, &h); err != nil {
		return err
	}
	if h.Status != "ready" {
		return fmt.Errorf("%w: status=%q postgres=%q", ErrRemoteUnavailable, h.Status, h.Postgres)
	}
	return nil
}

func (m *Mission01HTTPAdapter) applyHeaders(req *http.Request, ctx context.Context, mode walletAuthMode) {
	switch mode {
	case walletAuthPayout:
		if m.payoutAPIKey != "" {
			req.Header.Set("X-API-Key", m.payoutAPIKey)
		}
	case walletAuthPlayerOrService:
		if bearer := playerBearerFromContext(ctx); bearer != "" {
			req.Header.Set("Authorization", "Bearer "+bearer)
			return
		}
		if m.apiKey != "" {
			req.Header.Set("X-API-Key", m.apiKey)
		}
	default:
		if m.apiKey != "" {
			req.Header.Set("X-API-Key", m.apiKey)
		}
	}
}

func (m *Mission01HTTPAdapter) newJSONRequest(ctx context.Context, method, path, idemKey string, mode walletAuthMode, body any) (*http.Request, error) {
	raw, err := json.Marshal(body)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, method, m.baseURL+path, bytes.NewReader(raw))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	m.applyHeaders(req, ctx, mode)
	if idemKey != "" {
		req.Header.Set("Idempotency-Key", idemKey)
	}
	return req, nil
}

func (m *Mission01HTTPAdapter) doGETWithRetry(ctx context.Context, rawURL string, mode walletAuthMode, out any) (bool, error) {
	attempts := 1 + m.maxGETRetries
	var lastErr error
	for i := 0; i < attempts; i++ {
		req, err := http.NewRequestWithContext(ctx, http.MethodGet, rawURL, nil)
		if err != nil {
			return false, err
		}
		m.applyHeaders(req, ctx, mode)
		replayed, err := m.doJSON(req, out)
		if err == nil {
			return replayed, nil
		}
		lastErr = err
		if !errors.Is(err, ErrRemoteUnavailable) || i == attempts-1 {
			break
		}
		select {
		case <-ctx.Done():
			return false, ctx.Err()
		case <-time.After(15 * time.Millisecond):
		}
	}
	return false, lastErr
}

func (m *Mission01HTTPAdapter) doJSON(req *http.Request, out any) (bool, error) {
	resp, err := m.httpClient.Do(req)
	if err != nil {
		return false, fmt.Errorf("%w: %v", ErrRemoteUnavailable, err)
	}
	defer resp.Body.Close()
	data, err := io.ReadAll(io.LimitReader(resp.Body, 1<<20))
	if err != nil {
		return false, err
	}
	replayed := strings.EqualFold(resp.Header.Get("Idempotent-Replay"), "true")

	if resp.StatusCode >= 200 && resp.StatusCode < 300 {
		if out != nil {
			if len(data) == 0 {
				return replayed, fmt.Errorf("%w: empty 2xx response", ErrRemoteInvalidResponse)
			}
			if err := json.Unmarshal(data, out); err != nil {
				return replayed, err
			}
		}
		return replayed, nil
	}

	var errDTO FinancialCoreErrorDTO
	_ = json.Unmarshal(data, &errDTO)
	switch resp.StatusCode {
	case http.StatusUnauthorized:
		return false, fmt.Errorf("%w: %s", ErrRemoteUnauthorized, errDTO.Error)
	case http.StatusForbidden:
		return false, fmt.Errorf("%w: %s", ErrRemoteForbidden, errDTO.Error)
	case http.StatusUnprocessableEntity:
		return false, fmt.Errorf("%w: %s", ErrRemoteInsufficientFunds, errDTO.Error)
	case http.StatusConflict:
		if strings.Contains(strings.ToLower(errDTO.Code), "expired") || strings.Contains(strings.ToLower(errDTO.Error), "expired") {
			return false, fmt.Errorf("%w: %s", ErrRemoteReservationExpired, errDTO.Error)
		}
		return false, fmt.Errorf("%w: %s", ErrRemoteConflict, errDTO.Error)
	case http.StatusNotFound:
		return false, fmt.Errorf("%w: %s", ErrRemoteNotFound, errDTO.Error)
	case http.StatusBadGateway, http.StatusServiceUnavailable, http.StatusGatewayTimeout:
		return false, fmt.Errorf("%w: http %d (%s): %s", ErrRemoteUnavailable, resp.StatusCode, errDTO.Code, errDTO.Error)
	default:
		return false, fmt.Errorf("mission01-wallet: http %d (%s): %s", resp.StatusCode, errDTO.Code, errDTO.Error)
	}
}
