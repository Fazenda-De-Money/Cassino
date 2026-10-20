package wallet

import (
	"errors"
	"fmt"

	"core-zero/internal/ledger"
)

// RuntimeMode define explicitamente a política de fonte financeira.
type RuntimeMode string

const (
	// ModeFinancialCore exige Financial Core real sem qualquer fallback para memória.
	ModeFinancialCore RuntimeMode = "financial_core"
	// ModeTestInMemory é exclusivo para testes unitários/simulações isoladas.
	ModeTestInMemory RuntimeMode = "test_in_memory"
)

var ErrFallbackForbidden = errors.New("wallet: in-memory fallback is forbidden in financial_core runtime mode")

// BuildRuntimeAdapter constrói a única fonte financeira autorizada para o modo solicitado.
func BuildRuntimeAdapter(mode RuntimeMode, fcCfg Mission01Config, testLedger *ledger.Ledger) (Adapter, error) {
	switch mode {
	case ModeFinancialCore:
		if fcCfg.BaseURL == "" {
			return nil, fmt.Errorf("%w: FINANCIAL_CORE_URL is required", ErrFallbackForbidden)
		}
		if fcCfg.APIKey == "" {
			return nil, fmt.Errorf("%w: FINANCIAL_CORE_API_KEY is required", ErrFallbackForbidden)
		}
		return NewMission01HTTPAdapterWithConfig(fcCfg)
	case ModeTestInMemory:
		if testLedger == nil {
			return nil, fmt.Errorf("%w: test ledger is required in test_in_memory mode", ErrInvalidWalletRequest)
		}
		return NewLedgerAdapter(testLedger), nil
	default:
		return nil, fmt.Errorf("%w: unknown wallet runtime mode %q", ErrInvalidWalletRequest, mode)
	}
}
