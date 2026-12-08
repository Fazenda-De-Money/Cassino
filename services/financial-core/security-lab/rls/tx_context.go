package rls

import (
	"context"
	"errors"
	"fmt"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

const (
	RolePlayer          = "PLAYER"
	RoleSupport         = "SUPPORT"
	RoleOperator        = "OPERATOR"
	RoleAuditor         = "AUDITOR"
	RoleAccessAdmin     = "ACCESS_ADMIN"
	RoleInternalService = "INTERNAL_SERVICE"

	AudPlayerBFF     = "core-zero-player-bff"
	AudAdminAPI      = "core-zero-admin-api"
	AudFinancialCore = "core-zero-financial-core"
)

var ErrInvalidTxContext = errors.New("rls: invalid transaction context")

// TxContext transporta a identidade verificada pelo servidor para injeção local no PostgreSQL.
type TxContext struct {
	ActorID     string
	ActorRole   string
	SessionAud  string
	MFAVerified bool
}

// Validate verifica allowlist estrita antes de tocar o pool de conexões.
func (tc TxContext) Validate() error {
	trimmed := strings.TrimSpace(tc.ActorID)
	if trimmed == "" || len(trimmed) > 64 {
		return fmt.Errorf("%w: empty or oversized actor_id", ErrInvalidTxContext)
	}
	switch tc.ActorRole {
	case RolePlayer, RoleSupport, RoleOperator, RoleAuditor, RoleAccessAdmin, RoleInternalService:
	default:
		return fmt.Errorf("%w: unsupported actor_role %q", ErrInvalidTxContext, tc.ActorRole)
	}
	switch tc.SessionAud {
	case AudPlayerBFF, AudAdminAPI, AudFinancialCore:
	default:
		return fmt.Errorf("%w: unsupported session_aud %q", ErrInvalidTxContext, tc.SessionAud)
	}
	return nil
}

// WithTxContext abre transação e aplica contexto estritamente transacional via set_config(..., true).
func WithTxContext(ctx context.Context, pool *pgxpool.Pool, tc TxContext, fn func(pgx.Tx) error) error {
	if pool == nil || fn == nil {
		return fmt.Errorf("%w: nil pool or callback", ErrInvalidTxContext)
	}
	if err := tc.Validate(); err != nil {
		return err
	}
	tx, err := pool.BeginTx(ctx, pgx.TxOptions{})
	if err != nil {
		return err
	}
	defer func() {
		_ = tx.Rollback(ctx)
	}()

	if _, err := tx.Exec(
		ctx,
		`SELECT sec_app.set_tx_context($1, $2, $3, $4)`,
		tc.ActorID, tc.ActorRole, tc.SessionAud, tc.MFAVerified,
	); err != nil {
		return err
	}
	if err := fn(tx); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

// WithAnonymousTx executa transação sem definir contexto de ator no PostgreSQL (deve receber negação).
func WithAnonymousTx(ctx context.Context, pool *pgxpool.Pool, fn func(pgx.Tx) error) error {
	if pool == nil || fn == nil {
		return fmt.Errorf("%w: nil pool or callback", ErrInvalidTxContext)
	}
	tx, err := pool.BeginTx(ctx, pgx.TxOptions{})
	if err != nil {
		return err
	}
	defer func() {
		_ = tx.Rollback(ctx)
	}()
	if err := fn(tx); err != nil {
		return err
	}
	return tx.Commit(ctx)
}

// PoolSettingsSnapshot registra valores residuais de configuração de sessão no pool.
type PoolSettingsSnapshot struct {
	ActorID     string
	ActorRole   string
	SessionAud  string
	MFAVerified string
}

// InspectPoolSettings lê configurações GUC atuais na conexão obtida do pool para detectar vazamentos.
func InspectPoolSettings(ctx context.Context, pool *pgxpool.Pool) (PoolSettingsSnapshot, error) {
	var snap PoolSettingsSnapshot
	err := pool.QueryRow(
		ctx,
		`SELECT COALESCE(current_setting('app.actor_id', true), ''),
		        COALESCE(current_setting('app.actor_role', true), ''),
		        COALESCE(current_setting('app.session_aud', true), ''),
		        COALESCE(current_setting('app.mfa_verified', true), '')`,
	).Scan(&snap.ActorID, &snap.ActorRole, &snap.SessionAud, &snap.MFAVerified)
	return snap, err
}
