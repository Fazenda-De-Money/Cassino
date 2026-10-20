package wallet

import (
	"context"
	"errors"

	"core-zero/internal/ledger"
)

var (
	ErrReservationNotFound   = errors.New("wallet: reservation not found")
	ErrReservationIDRequired = errors.New("wallet: reservation_id is required")
	ErrInvalidWalletRequest  = errors.New("wallet: invalid request parameters")
)

// ReserveRequest solicita bloqueio de créditos virtuais antes do sorteio.
type ReserveRequest struct {
	IdempotencyKey string
	PlayerID       string
	RoundID        string
	Amount         int64
}

// SettleRequest liquida uma reserva pendente e credita eventual premiação.
type SettleRequest struct {
	IdempotencyKey string
	ReservationID  string
	PlayerID       string
	RoundID        string
	Stake          int64
	Payout         int64
}

// CancelRequest estorna uma reserva pendente em caso de falha pré-sorteio.
type CancelRequest struct {
	IdempotencyKey string
	ReservationID  string
	PlayerID       string
	RoundID        string
	Reason         string
}

// Receipt registra o comprovante idempotente da operação financeira.
type Receipt struct {
	OperationID   string `json:"operation_id"`
	ReservationID string `json:"reservation_id,omitempty"`
	Replayed      bool   `json:"replayed"`
}

// BalanceSnapshot representa o saldo atual em minor units (FCRED).
type BalanceSnapshot struct {
	PlayerID  string `json:"player_id"`
	Currency  string `json:"currency"`
	Available int64  `json:"available"`
	Reserved  int64  `json:"reserved"`
}

// Adapter desacopla o Game Engine da implementação concreta do Ledger (Missão 01 ou memória).
type Adapter interface {
	Reserve(ctx context.Context, req ReserveRequest) (Receipt, error)
	Settle(ctx context.Context, req SettleRequest) (Receipt, error)
	CancelReserve(ctx context.Context, req CancelRequest) (Receipt, error)
	GetReservation(ctx context.Context, reservationID string) (ReservationInfo, error)
	Balance(ctx context.Context, playerID string) (BalanceSnapshot, error)
	HealthCheck(ctx context.Context) error
}

// LedgerAdapter adapta *ledger.Ledger para a interface wallet.Adapter.
type LedgerAdapter struct {
	ledger *ledger.Ledger
}

// NewLedgerAdapter cria um adaptador conectado ao ledger em memória double-entry.
func NewLedgerAdapter(l *ledger.Ledger) *LedgerAdapter {
	return &LedgerAdapter{ledger: l}
}

func (a *LedgerAdapter) Reserve(_ context.Context, req ReserveRequest) (Receipt, error) {
	resID, replayed, err := a.ledger.Reserve(req.IdempotencyKey, req.PlayerID, req.RoundID, req.Amount)
	if err != nil {
		return Receipt{}, err
	}
	return Receipt{
		OperationID:   req.IdempotencyKey,
		ReservationID: resID,
		Replayed:      replayed,
	}, nil
}

func (a *LedgerAdapter) Settle(_ context.Context, req SettleRequest) (Receipt, error) {
	je, replayed, err := a.ledger.Settle(req.IdempotencyKey, req.ReservationID, req.PlayerID, req.RoundID, req.Stake, req.Payout)
	if err != nil {
		if errors.Is(err, ledger.ErrReservationNotFound) {
			return Receipt{}, ErrReservationNotFound
		}
		return Receipt{}, err
	}
	return Receipt{
		OperationID:   je.IdempotencyKey,
		ReservationID: req.ReservationID,
		Replayed:      replayed,
	}, nil
}

func (a *LedgerAdapter) CancelReserve(_ context.Context, req CancelRequest) (Receipt, error) {
	replayed, err := a.ledger.CancelReserve(req.IdempotencyKey, req.ReservationID, req.PlayerID, req.RoundID)
	if err != nil {
		if errors.Is(err, ledger.ErrReservationNotFound) {
			return Receipt{}, ErrReservationNotFound
		}
		return Receipt{}, err
	}
	return Receipt{
		OperationID:   req.IdempotencyKey,
		ReservationID: req.ReservationID,
		Replayed:      replayed,
	}, nil
}

func (a *LedgerAdapter) GetReservation(_ context.Context, reservationID string) (ReservationInfo, error) {
	snap, err := a.ledger.GetReservation(reservationID)
	if err != nil {
		if errors.Is(err, ledger.ErrReservationNotFound) {
			return ReservationInfo{}, ErrReservationNotFound
		}
		return ReservationInfo{}, err
	}
	return ReservationInfo{
		ID:       snap.ID,
		ReferenceID: snap.RoundID,
		Amount:   snap.Amount,
		Currency: ledger.Currency,
		Status:   ReservationStatus(snap.Status),
	}, nil
}

func (a *LedgerAdapter) Balance(_ context.Context, playerID string) (BalanceSnapshot, error) {
	avail, reserved := a.ledger.Balance(playerID)
	return BalanceSnapshot{
		PlayerID:  playerID,
		Currency:  ledger.Currency,
		Available: avail,
		Reserved:  reserved,
	}, nil
}

func (a *LedgerAdapter) HealthCheck(_ context.Context) error {
	return a.ledger.VerifyDoubleEntryInvariant()
}
