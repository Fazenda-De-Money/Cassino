package ledger

import (
	"context"
	"fmt"
	"strings"

	"github.com/core-zero/financial-core/internal/domain"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

type dbActorCtxKey struct{}

// WithDBActor associa o ator lógico ao contexto para propagação SET LOCAL em transações PostgreSQL.
func WithDBActor(ctx context.Context, actor Actor) context.Context {
	return context.WithValue(ctx, dbActorCtxKey{}, actor)
}

// dbActorFromContext exige propagação explícita de ator (fail-closed: sem fallback privilegiado implícito).
func dbActorFromContext(ctx context.Context) (Actor, bool) {
	actor, ok := ctx.Value(dbActorCtxKey{}).(Actor)
	if !ok {
		return Actor{}, false
	}
	return actor, true
}

func normalizeDBRole(actorType string) (string, bool) {
	switch strings.TrimSpace(actorType) {
	case "player", "service", "payout_service", "admin", "auditor", "reconciler", "system":
		return strings.TrimSpace(actorType), true
	default:
		return "", false
	}
}

func sanitizeDBActorID(actorID string) (string, bool) {
	trimmed := strings.TrimSpace(actorID)
	if trimmed == "" {
		return "", false
	}
	if len(trimmed) > 64 {
		return trimmed[:64], true
	}
	return trimmed, true
}

func applyTxRLSContext(ctx context.Context, tx pgx.Tx, actor Actor) error {
	role, roleOK := normalizeDBRole(actor.Type)
	id, idOK := sanitizeDBActorID(actor.ID)
	if !roleOK || !idOK {
		return fmt.Errorf("%w: invalid DB RLS actor (%q, %q)", domain.ErrUnauthorizedOwnership, actor.Type, actor.ID)
	}
	_, err := tx.Exec(ctx, `SELECT fc_sec.set_tx_context($1, $2)`, role, id)
	return err
}

// writeActorForLedgerMutation resolve explicitamente o ator RLS para mutações após autorização de domínio.
// Roles inválidos ou sem permissão de mutação falham fechado.
func writeActorForLedgerMutation(actor Actor, operation string) (Actor, error) {
	role := strings.TrimSpace(actor.Type)
	id, idOK := sanitizeDBActorID(actor.ID)
	if !idOK {
		return Actor{}, fmt.Errorf("%w: missing actor ID for %s", domain.ErrUnauthorizedOwnership, operation)
	}
	switch role {
	case "admin", "service", "payout_service", "reconciler", "system":
		return Actor{Type: role, ID: id}, nil
	case "api":
		// Chamadas internas de SDK/testes sem HTTP API mantêm auditoria explícita sob RoleService.
		svcID, _ := sanitizeDBActorID("internal:" + id)
		return Actor{Type: "service", ID: svcID}, nil
	case "player":
		switch operation {
		case "create_wallet", "transfer", "reserve":
			// A posse já foi validada via withActorReadTx sob RLS player; delega escrita double-entry de forma auditável.
			playerOpID, _ := sanitizeDBActorID("player-op:" + id)
			return Actor{Type: "service", ID: playerOpID}, nil
		default:
			return Actor{}, fmt.Errorf("%w: player actor cannot perform %s", domain.ErrUnauthorizedOwnership, operation)
		}
	default:
		return Actor{}, fmt.Errorf("%w: unauthorized actor role %q for %s", domain.ErrUnauthorizedOwnership, actor.Type, operation)
	}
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
		return fmt.Errorf("verify runtime role: %w", err)
	}
	if isSuper || bypassRLS || createRole || createDB {
		return fmt.Errorf(
			"forbidden database privileges for role %q: super=%v bypassrls=%v createrole=%v createdb=%v",
			roleName, isSuper, bypassRLS, createRole, createDB,
		)
	}
	return nil
}
