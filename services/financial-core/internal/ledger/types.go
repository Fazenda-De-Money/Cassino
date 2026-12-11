package ledger

import (
	"encoding/json"
	"strings"
	"time"

	"github.com/core-zero/financial-core/internal/domain"
	"github.com/google/uuid"
)

const (
	SystemMintOwnerID  = "system:mint"
	SystemHouseOwnerID = "system:house"
	SystemFeesOwnerID  = "system:fees"
)

type Actor struct {
	Type string `json:"type"`
	ID   string `json:"id"`
}

func normalizeActor(a Actor) Actor {
	return Actor{
		Type: strings.TrimSpace(a.Type),
		ID:   strings.TrimSpace(a.ID),
	}
}

func authorizeOwner(actor Actor, ownerID string) error {
	actorID := strings.TrimSpace(actor.ID)
	if actorID == "" {
		return domain.ErrUnauthorizedOwnership
	}
	switch strings.TrimSpace(actor.Type) {
	case "admin", "service", "payout_service", "system":
		return nil
	case "player":
		if actorID != strings.TrimSpace(ownerID) {
			return domain.ErrUnauthorizedOwnership
		}
		return nil
	default:
		return domain.ErrUnauthorizedOwnership
	}
}

type IdempotentResult[T any] struct {
	Value    T    `json:"value"`
	Replayed bool `json:"replayed"`
}

type CreateWalletRequest struct {
	OwnerID        string         `json:"owner_id"`
	Currency       string         `json:"currency"`
	IdempotencyKey string         `json:"-"`
	Actor          Actor          `json:"-"`
	Metadata       map[string]any `json:"metadata,omitempty"`
}

type GrantCreditsRequest struct {
	WalletID       uuid.UUID      `json:"wallet_id"`
	Amount         int64          `json:"amount"`
	ReferenceID    string         `json:"reference_id"`
	Description    string         `json:"description,omitempty"`
	Metadata       map[string]any `json:"metadata,omitempty"`
	IdempotencyKey string         `json:"-"`
	Actor          Actor          `json:"-"`
}

type TransferRequest struct {
	FromWalletID   uuid.UUID      `json:"from_wallet_id"`
	ToWalletID     uuid.UUID      `json:"to_wallet_id"`
	Amount         int64          `json:"amount"`
	Currency       string         `json:"currency,omitempty"`
	ReferenceID    string         `json:"reference_id"`
	Description    string         `json:"description,omitempty"`
	Metadata       map[string]any `json:"metadata,omitempty"`
	IdempotencyKey string         `json:"-"`
	Actor          Actor          `json:"-"`
}

type ReserveRequest struct {
	SourceWalletID      uuid.UUID      `json:"source_wallet_id"`
	DestinationWalletID uuid.UUID      `json:"destination_wallet_id"`
	Amount              int64          `json:"amount"`
	Currency            string         `json:"currency,omitempty"`
	ReferenceID         string         `json:"reference_id"`
	TTLSeconds          int64          `json:"ttl_seconds,omitempty"`
	Metadata            map[string]any `json:"metadata,omitempty"`
	IdempotencyKey      string         `json:"-"`
	Actor               Actor          `json:"-"`
}

type CaptureReservationRequest struct {
	ReservationID  uuid.UUID      `json:"reservation_id"`
	Amount         *int64         `json:"amount,omitempty"`
	Description    string         `json:"description,omitempty"`
	Metadata       map[string]any `json:"metadata,omitempty"`
	IdempotencyKey string         `json:"-"`
	Actor          Actor          `json:"-"`
}

type ReleaseReservationRequest struct {
	ReservationID  uuid.UUID      `json:"reservation_id"`
	Reason         string         `json:"reason,omitempty"`
	Metadata       map[string]any `json:"metadata,omitempty"`
	IdempotencyKey string         `json:"-"`
	Actor          Actor          `json:"-"`
}

type ReverseTransactionRequest struct {
	TransactionID  uuid.UUID      `json:"transaction_id"`
	Reason         string         `json:"reason,omitempty"`
	Metadata       map[string]any `json:"metadata,omitempty"`
	IdempotencyKey string         `json:"-"`
	Actor          Actor          `json:"-"`
}

type WalletDTO struct {
	ID               uuid.UUID `json:"id"`
	AccountID        uuid.UUID `json:"account_id"`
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

type EntryDTO struct {
	ID            int64     `json:"id"`
	EntryUID      uuid.UUID `json:"entry_uid"`
	TransactionID uuid.UUID `json:"transaction_id"`
	AccountID     uuid.UUID `json:"account_id"`
	WalletID      uuid.UUID `json:"wallet_id"`
	Direction     string    `json:"direction"`
	Amount        int64     `json:"amount"`
	Currency      string    `json:"currency"`
	BalanceAfter  int64     `json:"balance_after"`
	CreatedAt     time.Time `json:"created_at"`
}

type TransactionDTO struct {
	ID                    uuid.UUID       `json:"id"`
	TransactionType       string          `json:"transaction_type"`
	ReferenceID           string          `json:"reference_id"`
	IdempotencyKey        string          `json:"idempotency_key"`
	ReversedTransactionID *uuid.UUID      `json:"reversed_transaction_id,omitempty"`
	Description           string          `json:"description"`
	Metadata              json.RawMessage `json:"metadata"`
	CreatedAt             time.Time       `json:"created_at"`
	Entries               []EntryDTO      `json:"entries"`
}

type ReservationDTO struct {
	ID                  uuid.UUID       `json:"id"`
	SourceWalletID      uuid.UUID       `json:"source_wallet_id"`
	DestinationWalletID uuid.UUID       `json:"destination_wallet_id"`
	Amount              int64           `json:"amount"`
	CapturedAmount      int64           `json:"captured_amount"`
	Currency            string          `json:"currency"`
	Status              string          `json:"status"`
	ReferenceID         string          `json:"reference_id"`
	IdempotencyKey      string          `json:"idempotency_key"`
	LedgerTransactionID *uuid.UUID      `json:"ledger_transaction_id,omitempty"`
	ExpiresAt           time.Time       `json:"expires_at"`
	ResolvedAt          *time.Time      `json:"resolved_at,omitempty"`
	Metadata            json.RawMessage `json:"metadata"`
	CreatedAt           time.Time       `json:"created_at"`
	UpdatedAt           time.Time       `json:"updated_at"`
}

type WalletHistoryItem struct {
	ID              int64     `json:"id"`
	EntryUID        uuid.UUID `json:"entry_uid"`
	TransactionID   uuid.UUID `json:"transaction_id"`
	TransactionType string    `json:"transaction_type"`
	ReferenceID     string    `json:"reference_id"`
	Description     string    `json:"description"`
	Direction       string    `json:"direction"`
	Amount          int64     `json:"amount"`
	Currency        string    `json:"currency"`
	BalanceAfter    int64     `json:"balance_after"`
	CreatedAt       time.Time `json:"created_at"`
}

type EntryHistoryPage struct {
	Items      []WalletHistoryItem `json:"items"`
	NextCursor *int64              `json:"next_cursor,omitempty"`
	HasMore    bool                `json:"has_more"`
}

type Discrepancy struct {
	Kind       string `json:"kind"`
	EntityType string `json:"entity_type"`
	EntityID   string `json:"entity_id"`
	Expected   int64  `json:"expected"`
	Actual     int64  `json:"actual"`
	Detail     string `json:"detail"`
}

type ReconciliationReport struct {
	ID                  uuid.UUID     `json:"id"`
	Status              string        `json:"status"`
	WalletsChecked      int64         `json:"wallets_checked"`
	TransactionsChecked int64         `json:"transactions_checked"`
	ReservationsChecked int64         `json:"reservations_checked"`
	TotalDebits         int64         `json:"total_debits"`
	TotalCredits        int64         `json:"total_credits"`
	DiscrepancyCount    int32         `json:"discrepancy_count"`
	Discrepancies       []Discrepancy `json:"discrepancies"`
	DurationMs          int64         `json:"duration_ms"`
	StartedAt           time.Time     `json:"started_at"`
	FinishedAt          *time.Time    `json:"finished_at,omitempty"`
}

type AuditEventDTO struct {
	ID             int64           `json:"id"`
	EventUID       uuid.UUID       `json:"event_uid"`
	ActorType      string          `json:"actor_type"`
	ActorID        string          `json:"actor_id"`
	Action         string          `json:"action"`
	EntityType     string          `json:"entity_type"`
	EntityID       string          `json:"entity_id"`
	IdempotencyKey string          `json:"idempotency_key"`
	TraceID        string          `json:"trace_id"`
	BeforeState    json.RawMessage `json:"before_state,omitempty"`
	AfterState     json.RawMessage `json:"after_state"`
	Metadata       json.RawMessage `json:"metadata"`
	CreatedAt      time.Time       `json:"created_at"`
}

type OutboxEventDTO struct {
	ID            int64           `json:"id"`
	EventUID      uuid.UUID       `json:"event_uid"`
	AggregateType string          `json:"aggregate_type"`
	AggregateID   uuid.UUID       `json:"aggregate_id"`
	EventType     string          `json:"event_type"`
	Payload       json.RawMessage `json:"payload"`
	Headers       json.RawMessage `json:"headers"`
	Status        string          `json:"status"`
	Attempts      int32           `json:"attempts"`
	NextAttemptAt time.Time       `json:"next_attempt_at"`
	PublishedAt   *time.Time      `json:"published_at,omitempty"`
	LastError     string          `json:"last_error,omitempty"`
	CreatedAt     time.Time       `json:"created_at"`
}
