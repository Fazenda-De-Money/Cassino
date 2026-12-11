package ledger

import (
	"context"
	"errors"
	"testing"

	"github.com/core-zero/financial-core/internal/db"
	"github.com/core-zero/financial-core/internal/domain"
	"github.com/jackc/pgx/v5"
)

func TestWithTxFailClosedWithoutExplicitDBActor(t *testing.T) {
	var svc Service

	// Sem WithDBActor no contexto, withTx deve falhar fechado imediatamente (sem fallback "service").
	err := svc.withTx(context.Background(), pgx.TxOptions{IsoLevel: pgx.ReadCommitted}, func(context.Context, *db.Queries) error {
		t.Fatal("callback must not execute without explicit DB actor")
		return nil
	})
	if !errors.Is(err, domain.ErrUnauthorizedOwnership) {
		t.Fatalf("expected ErrUnauthorizedOwnership for missing DB actor, got %v", err)
	}

	// Role desconhecida ou vazia também falha fechado em normalizeDBRole / writeActorForLedgerMutation.
	if _, ok := normalizeDBRole("api"); ok {
		t.Fatal("normalizeDBRole must reject non-PostgreSQL role 'api'")
	}
	if _, ok := normalizeDBRole("hacker"); ok {
		t.Fatal("normalizeDBRole must reject arbitrary role 'hacker'")
	}
	if _, err := writeActorForLedgerMutation(Actor{Type: "auditor", ID: "aud-1"}, "transfer"); !errors.Is(err, domain.ErrUnauthorizedOwnership) {
		t.Fatalf("expected auditor write denial, got %v", err)
	}
	if _, err := writeActorForLedgerMutation(Actor{Type: "player", ID: "p1"}, "grant_credits"); !errors.Is(err, domain.ErrUnauthorizedOwnership) {
		t.Fatalf("expected player grant denial, got %v", err)
	}
}
