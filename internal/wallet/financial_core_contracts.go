package wallet

import "time"

// ReservationStatus reflete o enum oficial de ../core-zero-financial-core/api/openapi.yaml.
type ReservationStatus string

const (
	ReservationPending  ReservationStatus = "PENDING"
	ReservationCaptured ReservationStatus = "CAPTURED"
	ReservationReleased ReservationStatus = "RELEASED"
	ReservationExpired  ReservationStatus = "EXPIRED"
)

// ReservationInfo representa o estado consultável de uma reserva financeira (local ou remota).
type ReservationInfo struct {
	ID             string            `json:"id"`
	ReferenceID    string            `json:"reference_id"`
	Amount         int64             `json:"amount"`
	CapturedAmount int64             `json:"captured_amount"`
	Currency       string            `json:"currency"`
	Status         ReservationStatus `json:"status"`
}

// FinancialCoreWalletDTO corresponde ao schema Wallet do OpenAPI 3.1 do Financial Core.
type FinancialCoreWalletDTO struct {
	ID               string    `json:"id"`
	AccountID        string    `json:"account_id"`
	OwnerID          string    `json:"owner_id"`
	OwnerType        string    `json:"owner_type"`
	Currency         string    `json:"currency"`
	AvailableBalance int64     `json:"available_balance"`
	ReservedBalance  int64     `json:"reserved_balance"`
	PostedBalance    int64     `json:"posted_balance"`
	Version          int64     `json:"version"`
	Status           string    `json:"status"`
	CreatedAt        time.Time `json:"created_at"`
	UpdatedAt        time.Time `json:"updated_at"`
}

// FinancialCoreReservationDTO corresponde ao schema Reservation do OpenAPI 3.1.
type FinancialCoreReservationDTO struct {
	ID                  string            `json:"id"`
	SourceWalletID      string            `json:"source_wallet_id"`
	DestinationWalletID string            `json:"destination_wallet_id"`
	Amount              int64             `json:"amount"`
	CapturedAmount      int64             `json:"captured_amount"`
	Currency            string            `json:"currency"`
	Status              ReservationStatus `json:"status"`
	ReferenceID         string            `json:"reference_id"`
	IdempotencyKey      string            `json:"idempotency_key"`
	LedgerTransactionID *string           `json:"ledger_transaction_id,omitempty"`
	ExpiresAt           time.Time         `json:"expires_at"`
	ResolvedAt          *time.Time        `json:"resolved_at,omitempty"`
}

// FinancialCoreTransferDTO corresponde ao schema Transaction do OpenAPI 3.1.
type FinancialCoreTransferDTO struct {
	ID              string    `json:"id"`
	TransactionType string    `json:"transaction_type"`
	ReferenceID     string    `json:"reference_id"`
	IdempotencyKey  string    `json:"idempotency_key"`
	Description     string    `json:"description"`
	CreatedAt       time.Time `json:"created_at"`
}

// FinancialCoreErrorDTO corresponde ao schema ErrorResponse do OpenAPI 3.1.
type FinancialCoreErrorDTO struct {
	Code  string `json:"code"`
	Error string `json:"error"`
}

// FinancialCoreReserveBody corresponde a ReserveRequest (additionalProperties: false).
type FinancialCoreReserveBody struct {
	SourceWalletID      string         `json:"source_wallet_id"`
	DestinationWalletID string         `json:"destination_wallet_id"`
	Amount              int64          `json:"amount"`
	Currency            string         `json:"currency,omitempty"`
	ReferenceID         string         `json:"reference_id"`
	TTLSeconds          int64          `json:"ttl_seconds,omitempty"`
	Metadata            map[string]any `json:"metadata,omitempty"`
}

// FinancialCoreCaptureBody corresponde a CaptureReservationRequest (additionalProperties: false).
type FinancialCoreCaptureBody struct {
	Amount      *int64         `json:"amount,omitempty"`
	Description string         `json:"description,omitempty"`
	Metadata    map[string]any `json:"metadata,omitempty"`
}

// FinancialCoreReleaseBody corresponde a ReleaseReservationRequest (additionalProperties: false).
type FinancialCoreReleaseBody struct {
	Reason   string         `json:"reason,omitempty"`
	Metadata map[string]any `json:"metadata,omitempty"`
}

// FinancialCoreTransferBody corresponde a TransferRequest (additionalProperties: false).
type FinancialCoreTransferBody struct {
	FromWalletID string         `json:"from_wallet_id"`
	ToWalletID   string         `json:"to_wallet_id"`
	Amount       int64          `json:"amount"`
	Currency     string         `json:"currency,omitempty"`
	ReferenceID  string         `json:"reference_id"`
	Description  string         `json:"description,omitempty"`
	Metadata     map[string]any `json:"metadata,omitempty"`
}

// FinancialCoreHealthDTO representa a resposta de GET /readyz.
type FinancialCoreHealthDTO struct {
	Status   string `json:"status"`
	Postgres string `json:"postgres"`
	Redis    string `json:"redis"`
}
