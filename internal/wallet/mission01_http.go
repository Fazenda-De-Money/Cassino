package wallet

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"sync"
	"time"
)

var (
	ErrRemoteInsufficientFunds = errors.New("mission01-wallet: insufficient available balance")
	ErrRemoteConflict          = errors.New("mission01-wallet: conflict or idempotency mismatch")
	ErrRemoteNotFound          = errors.New("mission01-wallet: wallet or reservation not found")
	ErrRemoteInvalidResponse   = errors.New("mission01-wallet: invalid or empty response payload")
)

type mission01WalletDTO struct {
	ID               string `json:"id"`
	OwnerID          string `json:"owner_id"`
	Currency         string `json:"currency"`
	AvailableBalance int64  `json:"available_balance"`
	ReservedBalance  int64  `json:"reserved_balance"`
}

type mission01ReservationDTO struct {
	ID     string `json:"id"`
	Status string `json:"status"`
}

type mission01TransferDTO struct {
	ID string `json:"id"`
}

type mission01ErrorDTO struct {
	Code  string `json:"code"`
	Error string `json:"error"`
}

// Mission01HTTPAdapter integra o Game Engine ao servidor REST da Missão 01 (core-zero-financial-core /v1/*).
type Mission01HTTPAdapter struct {
	baseURL       string
	currency      string
	houseOwnerID  string
	actorID       string
	httpClient    *http.Client
	mu            sync.RWMutex
	walletIDCache map[string]string
}

// NewMission01HTTPAdapter cria o adaptador HTTP para a API /v1/* da Missão 01 sem seguir redirects externos.
func NewMission01HTTPAdapter(baseURL string, client *http.Client) *Mission01HTTPAdapter {
	noRedirect := func(_ *http.Request, _ []*http.Request) error {
		return http.ErrUseLastResponse
	}
	var resolvedClient *http.Client
	if client == nil {
		resolvedClient = &http.Client{
			Timeout:       5 * time.Second,
			CheckRedirect: noRedirect,
		}
	} else {
		cp := *client
		if cp.Timeout == 0 {
			cp.Timeout = 5 * time.Second
		}
		if cp.CheckRedirect == nil {
			cp.CheckRedirect = noRedirect
		}
		resolvedClient = &cp
	}

	return &Mission01HTTPAdapter{
		baseURL:       strings.TrimRight(baseURL, "/"),
		currency:      "FCRED",
		houseOwnerID:  "system:house",
		actorID:       "game-engine",
		httpClient:    resolvedClient,
		walletIDCache: make(map[string]string),
	}
}

func validateRemotePlayerID(playerID string) error {
	if playerID == "" || strings.TrimSpace(playerID) != playerID || strings.HasPrefix(playerID, "system:") {
		return fmt.Errorf("%w: valid non-system player_id required", ErrInvalidWalletRequest)
	}
	return nil
}

func (m *Mission01HTTPAdapter) getWalletByOwner(ctx context.Context, ownerID string) (mission01WalletDTO, error) {
	u := fmt.Sprintf("%s/v1/wallets/by-owner/%s?currency=%s", m.baseURL, url.PathEscape(ownerID), url.QueryEscape(m.currency))
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, u, nil)
	if err != nil {
		return mission01WalletDTO{}, err
	}
	req.Header.Set("X-Actor-ID", m.actorID)
	var dto mission01WalletDTO
	if _, err := m.doJSON(req, &dto); err != nil {
		return mission01WalletDTO{}, err
	}
	if dto.ID == "" {
		return mission01WalletDTO{}, fmt.Errorf("%w: wallet id missing for %s", ErrRemoteInvalidResponse, ownerID)
	}
	m.mu.Lock()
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

	body := map[string]any{
		"source_wallet_id":      srcID,
		"destination_wallet_id": dstID,
		"amount":                req.Amount,
		"currency":              m.currency,
		"reference_id":          req.RoundID,
		"ttl_seconds":           300,
	}
	httpReq, err := m.newJSONRequest(ctx, http.MethodPost, "/v1/reservations", req.IdempotencyKey, body)
	if err != nil {
		return Receipt{}, err
	}
	var res mission01ReservationDTO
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
	capReq, err := m.newJSONRequest(ctx, http.MethodPost, "/v1/reservations/"+url.PathEscape(req.ReservationID)+"/capture", captureKey, map[string]any{
		"amount":      req.Stake,
		"description": "game round stake capture " + req.RoundID,
	})
	if err != nil {
		return Receipt{}, err
	}
	var capRes mission01ReservationDTO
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
	txReq, err := m.newJSONRequest(ctx, http.MethodPost, "/v1/transfers", payoutKey, map[string]any{
		"from_wallet_id": houseID,
		"to_wallet_id":   playerID,
		"amount":         req.Payout,
		"currency":       m.currency,
		"reference_id":   req.RoundID,
		"description":    "game round payout " + req.RoundID,
	})
	if err != nil {
		return Receipt{}, err
	}
	var txRes mission01TransferDTO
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
	if req.IdempotencyKey == "" {
		return Receipt{}, fmt.Errorf("%w: idempotency_key required", ErrInvalidWalletRequest)
	}
	if err := validateRemotePlayerID(req.PlayerID); err != nil {
		return Receipt{}, err
	}
	if req.ReservationID == "" {
		return Receipt{}, ErrReservationIDRequired
	}

	relReq, err := m.newJSONRequest(ctx, http.MethodPost, "/v1/reservations/"+url.PathEscape(req.ReservationID)+"/release", req.IdempotencyKey, map[string]any{
		"reason": req.Reason,
	})
	if err != nil {
		return Receipt{}, err
	}
	var relRes mission01ReservationDTO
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

func (m *Mission01HTTPAdapter) newJSONRequest(ctx context.Context, method, path, idemKey string, body any) (*http.Request, error) {
	raw, err := json.Marshal(body)
	if err != nil {
		return nil, err
	}
	req, err := http.NewRequestWithContext(ctx, method, m.baseURL+path, bytes.NewReader(raw))
	if err != nil {
		return nil, err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("X-Actor-ID", m.actorID)
	if idemKey != "" {
		req.Header.Set("Idempotency-Key", idemKey)
	}
	return req, nil
}

func (m *Mission01HTTPAdapter) doJSON(req *http.Request, out any) (bool, error) {
	resp, err := m.httpClient.Do(req)
	if err != nil {
		return false, err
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

	var errDTO mission01ErrorDTO
	_ = json.Unmarshal(data, &errDTO)
	switch resp.StatusCode {
	case http.StatusUnprocessableEntity:
		return false, fmt.Errorf("%w: %s", ErrRemoteInsufficientFunds, errDTO.Error)
	case http.StatusConflict:
		return false, fmt.Errorf("%w: %s", ErrRemoteConflict, errDTO.Error)
	case http.StatusNotFound:
		return false, fmt.Errorf("%w: %s", ErrRemoteNotFound, errDTO.Error)
	default:
		return false, fmt.Errorf("mission01-wallet: http %d (%s): %s", resp.StatusCode, errDTO.Code, errDTO.Error)
	}
}
