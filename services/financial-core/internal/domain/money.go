package domain

import (
	"crypto/sha256"
	"encoding/hex"
	"encoding/json"
	"fmt"
	"math"

	"github.com/google/uuid"
)

const DefaultCurrency = "FCRED"

type AccountType string

const (
	AccountAsset     AccountType = "ASSET"
	AccountLiability AccountType = "LIABILITY"
	AccountEquity    AccountType = "EQUITY"
	AccountRevenue   AccountType = "REVENUE"
	AccountExpense   AccountType = "EXPENSE"
)

type EntryDirection string

const (
	DirectionDebit  EntryDirection = "DEBIT"
	DirectionCredit EntryDirection = "CREDIT"
)

type OwnerType string

const (
	OwnerPlayer OwnerType = "PLAYER"
	OwnerSystem OwnerType = "SYSTEM"
)

type EntrySpec struct {
	AccountID   uuid.UUID
	AccountType AccountType
	WalletID    uuid.UUID
	Direction   EntryDirection
	Amount      int64
	Currency    string
}

// SafeAdd soma dois inteiros int64 detectando overflow/underflow.
func SafeAdd(a, b int64) (int64, error) {
	if b > 0 && a > math.MaxInt64-b {
		return 0, ErrOverflow
	}
	if b < 0 && a < math.MinInt64-b {
		return 0, ErrOverflow
	}
	return a + b, nil
}

// SafeSub subtrai b de a detectando overflow/underflow em int64.
func SafeSub(a, b int64) (int64, error) {
	if b < 0 && a > math.MaxInt64+b {
		return 0, ErrOverflow
	}
	if b > 0 && a < math.MinInt64+b {
		return 0, ErrOverflow
	}
	return a - b, nil
}

// SignedDelta converte direção (DEBIT/CREDIT) e natureza contábil em delta de saldo.
// Contas credoras (LIABILITY, EQUITY, REVENUE) aumentam com CREDIT e diminuem com DEBIT.
// Contas devedoras (ASSET, EXPENSE) aumentam com DEBIT e diminuem com CREDIT.
func SignedDelta(accountType AccountType, dir EntryDirection, amount int64) (int64, error) {
	if amount <= 0 {
		return 0, ErrInvalidAmount
	}

	var creditNormal bool
	switch accountType {
	case AccountLiability, AccountEquity, AccountRevenue:
		creditNormal = true
	case AccountAsset, AccountExpense:
		creditNormal = false
	default:
		return 0, fmt.Errorf("%w: unknown account type %q", ErrInvalidInput, accountType)
	}

	switch dir {
	case DirectionCredit:
		if creditNormal {
			return amount, nil
		}
		return -amount, nil
	case DirectionDebit:
		if creditNormal {
			return -amount, nil
		}
		return amount, nil
	default:
		return 0, fmt.Errorf("%w: unknown direction %q", ErrInvalidInput, dir)
	}
}

// InvertDirection retorna o sentido oposto para lançamentos compensatórios.
func InvertDirection(dir EntryDirection) (EntryDirection, error) {
	switch dir {
	case DirectionDebit:
		return DirectionCredit, nil
	case DirectionCredit:
		return DirectionDebit, nil
	default:
		return "", fmt.Errorf("%w: unknown direction %q", ErrInvalidInput, dir)
	}
}

// ValidateBalancedEntries garante partidas dobradas: >= 2 entradas, valores > 0, moeda única e sum(DEBIT) == sum(CREDIT).
func ValidateBalancedEntries(entries []EntrySpec) error {
	if len(entries) < 2 {
		return fmt.Errorf("%w: at least 2 entries required", ErrUnbalancedEntries)
	}

	currency := entries[0].Currency
	if currency == "" {
		return fmt.Errorf("%w: empty currency", ErrInvalidInput)
	}

	var totalDebit, totalCredit int64
	for _, e := range entries {
		if e.Amount <= 0 {
			return ErrInvalidAmount
		}
		if e.Currency != currency {
			return ErrCurrencyMismatch
		}
		var err error
		switch e.Direction {
		case DirectionDebit:
			totalDebit, err = SafeAdd(totalDebit, e.Amount)
		case DirectionCredit:
			totalCredit, err = SafeAdd(totalCredit, e.Amount)
		default:
			return fmt.Errorf("%w: invalid direction %q", ErrInvalidInput, e.Direction)
		}
		if err != nil {
			return err
		}
	}

	if totalDebit != totalCredit || totalDebit <= 0 {
		return fmt.Errorf("%w: debits=%d credits=%d", ErrUnbalancedEntries, totalDebit, totalCredit)
	}
	return nil
}

// CanonicalRequestHash produz SHA-256 hex sobre JSON determinístico (chaves ordenadas pelo encoding/json em structs e maps).
func CanonicalRequestHash(v any) (string, error) {
	raw, err := json.Marshal(v)
	if err != nil {
		return "", fmt.Errorf("marshal canonical request: %w", err)
	}
	sum := sha256.Sum256(raw)
	return hex.EncodeToString(sum[:]), nil
}
