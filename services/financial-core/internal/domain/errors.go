package domain

import "errors"

var (
	ErrInvalidAmount          = errors.New("amount must be strictly positive")
	ErrInvalidInput           = errors.New("invalid input")
	ErrInsufficientFunds      = errors.New("insufficient available balance")
	ErrWalletNotFound         = errors.New("wallet not found")
	ErrWalletAlreadyExists    = errors.New("wallet already exists for owner and currency")
	ErrAccountFrozen          = errors.New("account or wallet is not active")
	ErrCurrencyMismatch       = errors.New("currency mismatch")
	ErrSameWallet             = errors.New("source and destination wallets must differ")
	ErrIdempotencyKeyRequired = errors.New("idempotency key is required")
	ErrIdempotencyConflict    = errors.New("idempotency key already used with different payload")
	ErrIdempotencyInProgress  = errors.New("idempotency key operation is currently in progress")
	ErrTransactionNotFound    = errors.New("ledger transaction not found")
	ErrAlreadyReversed        = errors.New("transaction has already been reversed")
	ErrCannotReverseReversal  = errors.New("reversal transaction cannot be reversed")
	ErrSystemAccountForbidden = errors.New("operation forbidden on system account")
	ErrReservationNotFound    = errors.New("wallet reservation not found")
	ErrReservationNotPending  = errors.New("wallet reservation is not pending")
	ErrReservationExpired     = errors.New("wallet reservation has expired")
	ErrCaptureExceedsReserve  = errors.New("capture amount exceeds reserved amount")
	ErrUnbalancedEntries      = errors.New("ledger entries are not balanced")
	ErrOverflow               = errors.New("integer balance overflow")
	ErrSystemAccountMissing   = errors.New("system account missing")
	ErrUnauthorizedOwnership  = errors.New("actor is not authorized to access this wallet")
)
