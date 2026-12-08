package ledger

import (
	"context"
	"fmt"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type dbActorCtxKey struct{}

// WithDBActor associa o ator lógico ao contexto para propagação SET LOCAL em transações PostgreSQL.
func WithDBActor(ctx context.Context, actor Actor) context.Context {
	return context.WithValue(ctx, dbActorCtxKey{}, normalizeActor(actor))
}

func dbActorFromContext(ctx context.Context) Actor {
	if actor, ok := ctx.Value(dbActorCtxKey{}).(Actor); ok {
		return actor
	}
	return Actor{Type: "service", ID: "ledger-internal"}
}

func normalizeDBRole(actorType string) string {
	switch strings.TrimSpace(actorType) {
	case "player", "service", "payout_service", "admin", "auditor", "reconciler", "system":
		return strings.TrimSpace(actorType)
	default:
		return "service"
	}
}

func sanitizeDBActorID(actorID string) string {
	trimmed := strings.TrimSpace(actorID)
	if trimmed == "" {
		return "ledger-internal"
	}
	if len(trimmed) > 64 {
		return trimmed[:64]
	}
	return trimmed
}

func applyTxRLSContext(ctx context.Context, tx pgx.Tx, actor Actor) error {
	role := normalizeDBRole(actor.Type)
	id := sanitizeDBActorID(actor.ID)
	_, err := tx.Exec(ctx, `SELECT fc_sec.set_tx_context($1, $2)`, role, id)
	return err
}

// VerifyRuntimeRoleHardened verifica no PostgreSQL que a role conectada não possui privilégios proibidos.
func VerifyRuntimeRoleHardened(ctx context.Context, pool *pgxpool.Pool) error {
	if pool == nil {
		return fmt.Errorf("runtime pool is nil")
	}
	var roleName string
	var isSuper, bypassRLS, createRole, createDB bool
	err := pool.QueryRow(
		ctx,
		`SELECT rolname, rolsuper, rolbypassrls, rolcreaterole, rolcreatedb
		 FROM pg_roles
		 WHERE rolname = current_user`,
	).Scan(&roleName, &isSuper, &bypassRLS, &createRole, &createDB)
	if err != nil {
		return fmt.Errorf("inspect runtime role privileges: %w", err)
	}
	if isSuper || bypassRLS || createRole || createDB || isManagedAdminRoleName(roleName) {
		return fmt.Errorf(
			"runtime role %q violates least privilege (super=%v bypassrls=%v createrole=%v createdb=%v)",
			roleName, isSuper, bypassRLS, createRole, createDB,
		)
	}
	return nil
}

func isManagedAdminRoleName(roleName string) bool {
	switch strings.ToLower(strings.TrimSpace(roleName)) {
	case "postgres", "supabase_admin", "service_role":
		return true
	default:
		return false
	}
}
