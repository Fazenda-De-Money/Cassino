package auth

import "slices"

const (
	AudienceFinancialCore = "core-zero-financial-core"
	AudienceGameEngine    = "core-zero-game-engine"
	AudiencePlayerBFF     = "core-zero-player-bff"
	AudienceAdminAPI      = "core-zero-admin-api"

	ScopeWalletCreate       = "wallet:create"
	ScopeWalletRead         = "wallet:read"
	ScopeWalletEntriesRead  = "wallet:entries:read"
	ScopeLedgerTransfer     = "ledger:transfer"
	ScopeLedgerPayout       = "ledger:payout"
	ScopeLedgerTxRead       = "ledger:tx:read"
	ScopeReservationCreate  = "reservation:create"
	ScopeReservationRead    = "reservation:read"
	ScopeReservationCapture = "reservation:capture"
	ScopeReservationRelease = "reservation:release"
	ScopeAdminGrant         = "admin:grant"
	ScopeAdminReverse       = "admin:reverse"
	ScopeAdminResvExpire    = "admin:reservation:expire"
	ScopeReconcileRun       = "reconcile:run"
	ScopeReconcileRead      = "reconcile:read"
	ScopeAuditRead          = "audit:read"
	ScopeOutboxRead         = "outbox:read"
	ScopeMetricsRead        = "metrics:read"
	ScopeAdminTokenRevoke   = "admin:token:revoke"
)

// DefaultScopesForRole devolve escopos mínimos para credenciais estáticas ou papéis operacionais.
func DefaultScopesForRole(role string) []string {
	switch role {
	case RolePlayer:
		return []string{
			ScopeWalletCreate, ScopeWalletRead, ScopeWalletEntriesRead,
			ScopeLedgerTransfer, ScopeLedgerTxRead,
			ScopeReservationCreate, ScopeReservationRead,
		}
	case RoleService:
		return []string{
			ScopeWalletCreate, ScopeWalletRead, ScopeWalletEntriesRead,
			ScopeLedgerTransfer, ScopeLedgerTxRead,
			ScopeReservationCreate, ScopeReservationRead, ScopeReservationCapture, ScopeReservationRelease,
		}
	case RolePayoutService:
		return []string{ScopeLedgerPayout}
	case RoleAuditor:
		return []string{ScopeAuditRead, ScopeReconcileRead, ScopeOutboxRead}
	case RoleReconciler:
		return []string{ScopeReconcileRun, ScopeReconcileRead}
	case RoleAdmin:
		return []string{
			ScopeWalletCreate, ScopeWalletRead, ScopeWalletEntriesRead,
			ScopeLedgerTransfer, ScopeLedgerPayout, ScopeLedgerTxRead,
			ScopeReservationCreate, ScopeReservationRead, ScopeReservationCapture, ScopeReservationRelease,
			ScopeAdminGrant, ScopeAdminReverse, ScopeAdminResvExpire,
			ScopeReconcileRun, ScopeReconcileRead, ScopeAuditRead, ScopeOutboxRead, ScopeMetricsRead, ScopeAdminTokenRevoke,
		}
	default:
		return nil
	}
}

// HasScope verifica se a lista de scopes contém o escopo requerido pelo endpoint.
func HasScope(scopes []string, required string) bool {
	if required == "" {
		return true
	}
	return slices.Contains(scopes, required)
}
