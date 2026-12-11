package ledger_test

import (
	"context"
	"errors"
	"sync"
	"testing"
	"time"

	"github.com/core-zero/financial-core/internal/domain"
	"github.com/core-zero/financial-core/internal/ledger"
	"github.com/core-zero/financial-core/internal/testutil"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5"
)

func TestRLSFailClosedContextAndDirectSQLIsolation(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	t.Cleanup(cancel)

	env, err := testutil.StartHardenedEnv(ctx, 12)
	if err != nil {
		t.Fatalf("StartHardenedEnv: %v", err)
	}
	t.Cleanup(env.Close)

	svc := ledger.NewService(env.RuntimePool, nil, nil)
	if err := svc.SeedSystemAccounts(ctx); err != nil {
		t.Fatalf("SeedSystemAccounts: %v", err)
	}

	// 1. Ator vazio (sem fallback implícito "api"/"system"), role inválida ou ID ausente falham fechado.
	if _, errEmptyActor := svc.CreateWallet(ctx, ledger.CreateWalletRequest{
		OwnerID:        "synth-rls-empty",
		Currency:       "FCRED",
		IdempotencyKey: "rls-empty-actor",
	}); !errors.Is(errEmptyActor, domain.ErrUnauthorizedOwnership) {
		t.Fatalf("expected ErrUnauthorizedOwnership for empty actor, got %v", errEmptyActor)
	}

	if _, errEmptyRead := svc.GetWalletByOwnerForActor(ctx, "player-missing", "FCRED", ledger.Actor{}); !errors.Is(errEmptyRead, domain.ErrUnauthorizedOwnership) {
		t.Fatalf("expected ErrUnauthorizedOwnership for empty read actor, got %v", errEmptyRead)
	}

	_, errBadRole := svc.CreateWallet(ctx, ledger.CreateWalletRequest{
		OwnerID:        "synth-rls-invalid",
		Currency:       "FCRED",
		IdempotencyKey: "rls-bad-role",
		Actor:          ledger.Actor{Type: "hacker", ID: "evil"},
	})
	if !errors.Is(errBadRole, domain.ErrUnauthorizedOwnership) {
		t.Fatalf("expected ErrUnauthorizedOwnership for invalid actor role, got %v", errBadRole)
	}

	_, errMissingID := svc.GrantCredits(ctx, ledger.GrantCreditsRequest{
		WalletID:       uuid.New(),
		Amount:         100,
		ReferenceID:    "bad-id",
		IdempotencyKey: "rls-bad-id",
		Actor:          ledger.Actor{Type: "admin", ID: "   "},
	})
	if !errors.Is(errMissingID, domain.ErrUnauthorizedOwnership) {
		t.Fatalf("expected ErrUnauthorizedOwnership for blank actor id, got %v", errMissingID)
	}

	// 2. Criar dois jogadores sintéticos sob RLS endurecido e testar leitura/escrita/rollback/concorrência.
	wA, err := svc.CreateWallet(ctx, ledger.CreateWalletRequest{
		OwnerID:        "synth-pA",
		Currency:       "FCRED",
		IdempotencyKey: "rls-cw-a",
		Actor:          ledger.Actor{Type: "player", ID: "synth-pA"},
	})
	if err != nil {
		t.Fatalf("CreateWallet A: %v", err)
	}
	wB, err := svc.CreateWallet(ctx, ledger.CreateWalletRequest{
		OwnerID:        "synth-pB",
		Currency:       "FCRED",
		IdempotencyKey: "rls-cw-b",
		Actor:          ledger.Actor{Type: "player", ID: "synth-pB"},
	})
	if err != nil {
		t.Fatalf("CreateWallet B: %v", err)
	}

	// 3. Player tentando INSERT/UPDATE/DELETE direto sob FORCE RLS deve ser bloqueado pelo PostgreSQL.
	txDirect, err := env.RuntimePool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.ReadCommitted})
	if err != nil {
		t.Fatalf("BeginTx direct: %v", err)
	}
	if _, err := txDirect.Exec(ctx, `SELECT fc_sec.set_tx_context('player', 'synth-pA')`); err != nil {
		t.Fatalf("set_tx_context player: %v", err)
	}
	if _, err := txDirect.Exec(ctx, `INSERT INTO public.idempotency_keys (operation, key, request_hash, status) VALUES ('x','k','h','COMPLETED')`); err == nil {
		t.Fatal("expected RLS rejection on direct player INSERT into idempotency_keys")
	}
	_ = txDirect.Rollback(ctx)

	// Reutilização da mesma conexão após ROLLBACK sem set_tx_context não deve vazar contexto anterior.
	var roleAfter, idAfter string
	var visibleAfter int
	if err := env.RuntimePool.QueryRow(ctx, `SELECT COALESCE(fc_sec.current_actor_role(),''), COALESCE(fc_sec.current_actor_id(),''), (SELECT count(*) FROM public.wallets)`).Scan(&roleAfter, &idAfter, &visibleAfter); err != nil {
		t.Fatalf("post-rollback check: %v", err)
	}
	if roleAfter != "" || idAfter != "" || visibleAfter != 0 {
		t.Fatalf("context leaked after rollback: role=%q id=%q visible=%d", roleAfter, idAfter, visibleAfter)
	}

	// 4. UPDATE e DELETE diretos de player em public.wallets falham sob RLS.
	for _, stmt := range []string{
		`UPDATE public.wallets SET available_balance = 999999 WHERE id = $1`,
		`DELETE FROM public.wallets WHERE id = $1`,
	} {
		txMut, err := env.RuntimePool.BeginTx(ctx, pgx.TxOptions{IsoLevel: pgx.ReadCommitted})
		if err != nil {
			t.Fatalf("BeginTx mut: %v", err)
		}
		_, _ = txMut.Exec(ctx, `SELECT fc_sec.set_tx_context('player', 'synth-pA')`)
		tag, execErr := txMut.Exec(ctx, stmt, wA.Value.ID)
		if execErr == nil && tag.RowsAffected() > 0 {
			t.Fatalf("expected RLS/permission block for %q, rows=%d", stmt, tag.RowsAffected())
		}
		_ = txMut.Rollback(ctx)
	}

	// 5. Concorrência: player A e player B consultam simultaneamente sem vazamento cruzado.
	var wg sync.WaitGroup
	for i := 0; i < 20; i++ {
		wg.Add(1)
		go func(iter int) {
			defer wg.Done()
			if iter%2 == 0 {
				if _, err := svc.GetWalletForActor(ctx, wB.Value.ID, ledger.Actor{Type: "player", ID: "synth-pA"}); err == nil {
					t.Errorf("player A read player B wallet")
				}
			} else {
				if _, err := svc.GetWalletForActor(ctx, wA.Value.ID, ledger.Actor{Type: "player", ID: "synth-pB"}); err == nil {
					t.Errorf("player B read player A wallet")
				}
			}
		}(i)
	}
	wg.Wait()
}
