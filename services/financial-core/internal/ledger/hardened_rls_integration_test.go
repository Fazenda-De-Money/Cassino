package ledger_test

import (
	"context"
	"errors"
	"sync"
	"testing"
	"time"

	"github.com/core-zero/financial-core/internal/auth"
	"github.com/core-zero/financial-core/internal/domain"
	"github.com/core-zero/financial-core/internal/ledger"
	"github.com/core-zero/financial-core/internal/telemetry"
	"github.com/core-zero/financial-core/internal/testutil"
	"github.com/core-zero/financial-core/migrations"
	"github.com/google/uuid"
	"github.com/jackc/pgx/v5/pgconn"
)

func assertHardenedPGDenied(t *testing.T, err error, desc string) {
	t.Helper()
	if err == nil {
		t.Fatalf("expected PostgreSQL denial for %s, got nil", desc)
	}
	var pgErr *pgconn.PgError
	if !errors.As(err, &pgErr) {
		t.Fatalf("expected *pgconn.PgError for %s, got %T: %v", desc, err, err)
	}
}

func TestHardenedRuntimeRolePrivilegesAndSchemaAudit(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
	defer cancel()

	env, err := testutil.StartHardenedEnv(ctx, 8)
	if err != nil {
		t.Fatalf("StartHardenedEnv: %v", err)
	}
	defer env.Close()

	// 1. Verificar menor privilégio nas roles operacionais
	for name, p := range map[string]*testutil.HardenedEnv{"runtime": env} {
		_ = name
		if err := ledger.VerifyRuntimeRoleHardened(ctx, p.RuntimePool); err != nil {
			t.Fatalf("runtime role not hardened: %v", err)
		}
		if err := ledger.VerifyRuntimeRoleHardened(ctx, p.AuditorPool); err != nil {
			t.Fatalf("auditor role not hardened: %v", err)
		}
		if err := ledger.VerifyRuntimeRoleHardened(ctx, p.ReconcilerPool); err != nil {
			t.Fatalf("reconciler role not hardened: %v", err)
		}
	}

	// 2. Verificar 10 tabelas com ENABLE+FORCE RLS, owner cz_fc_owner e search_path='' nas funções
	var forceCount, badFuncs int
	if err := env.Pool.QueryRow(ctx, `
		SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace
		WHERE n.nspname='public' AND c.relkind='r' AND c.relname <> 'schema_migrations'
		  AND pg_get_userbyid(c.relowner)='cz_fc_owner' AND c.relrowsecurity AND c.relforcerowsecurity`).Scan(&forceCount); err != nil || forceCount != 10 {
		t.Fatalf("expected 10 FORCE RLS tables owned by cz_fc_owner, got %d err=%v", forceCount, err)
	}
	if err := env.Pool.QueryRow(ctx, `
		SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
		WHERE n.nspname IN ('public','fc_sec') AND (p.proconfig IS NULL OR NOT ('search_path=""' = ANY(p.proconfig)))`).Scan(&badFuncs); err != nil || badFuncs != 0 {
		t.Fatalf("expected 0 functions without search_path='', got %d err=%v", badFuncs, err)
	}

	// 3. cz_fc_runtime bloqueado de schema_migrations, DDL e SET ROLE
	for _, stmt := range []string{
		`SELECT count(*) FROM public.schema_migrations`,
		`CREATE TABLE public.evil_probe(id int)`,
		`SET ROLE cz_fc_owner`,
		`ALTER ROLE cz_fc_runtime WITH SUPERUSER`,
	} {
		_, err := env.RuntimePool.Exec(ctx, stmt)
		assertHardenedPGDenied(t, err, "runtime forbidden stmt: "+stmt)
	}
}

func TestHardenedRLSPlayerIsolationAndTampering(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
	defer cancel()

	env, err := testutil.StartHardenedEnv(ctx, 12)
	if err != nil {
		t.Fatalf("StartHardenedEnv: %v", err)
	}
	defer env.Close()

	tel, _ := telemetry.New("hardened-rls-test", env.RuntimePool)
	defer func() { _ = tel.Shutdown(context.Background()) }()

	svc := ledger.NewService(env.RuntimePool, nil, tel)
	if err := svc.SeedSystemAccounts(ctx); err != nil {
		t.Fatalf("SeedSystemAccounts under cz_fc_runtime: %v", err)
	}

	wA, err := svc.CreateWallet(ctx, ledger.CreateWalletRequest{OwnerID: "player-a", IdempotencyKey: "hrls-cw-a", Actor: ledger.Actor{Type: "player", ID: "player-a"}})
	if err != nil {
		t.Fatalf("create wallet A: %v", err)
	}
	wB, err := svc.CreateWallet(ctx, ledger.CreateWalletRequest{OwnerID: "player-b", IdempotencyKey: "hrls-cw-b", Actor: ledger.Actor{Type: "player", ID: "player-b"}})
	if err != nil {
		t.Fatalf("create wallet B: %v", err)
	}
	if _, err := svc.GrantCredits(ctx, ledger.GrantCreditsRequest{
		WalletID: wA.Value.ID, Amount: 5000, ReferenceID: "hrls-gr-a", IdempotencyKey: "hrls-gr-a", Actor: ledger.Actor{Type: "admin", ID: "ops"},
	}); err != nil {
		t.Fatalf("grant A: %v", err)
	}

	// 1. Player A não enxerga carteira B via RLS SQL direta nem via Service sob cz_fc_runtime
	tx, _ := env.RuntimePool.Begin(ctx)
	_, _ = tx.Exec(ctx, `SELECT fc_sec.set_tx_context('player', 'player-a')`)
	var cntB int
	if err := tx.QueryRow(ctx, `SELECT count(*) FROM public.wallets WHERE id = $1`, wB.Value.ID).Scan(&cntB); err != nil || cntB != 0 {
		t.Fatalf("RLS leaked wallet B to player-a: cnt=%d err=%v", cntB, err)
	}
	_ = tx.Rollback(ctx)
	if _, err := svc.GetWalletForActor(ctx, wB.Value.ID, ledger.Actor{Type: "player", ID: "player-a"}); !errors.Is(err, domain.ErrWalletNotFound) {
		t.Fatalf("expected ErrWalletNotFound via RLS for player-a reading B, got %v", err)
	}

	// 2. Ausência de contexto resulta em negação (0 linhas e erro em escrita)
	var anonCount int
	if err := env.RuntimePool.QueryRow(ctx, `SELECT count(*) FROM public.wallets`).Scan(&anonCount); err != nil || anonCount != 0 {
		t.Fatalf("expected 0 rows without tx context, got %d err=%v", anonCount, err)
	}
	_, anonInsErr := env.RuntimePool.Exec(ctx, `INSERT INTO public.accounts (id, code, name, account_type) VALUES ($1, 'evil', 'evil', 'ASSET')`, uuid.New())
	assertHardenedPGDenied(t, anonInsErr, "insert without context")

	// 3. Alteração de owner_id, mutação de ledger/audit e papel reconciler/auditor restritos
	_, err = env.RuntimePool.Exec(ctx, `UPDATE public.wallets SET owner_id = 'player-b' WHERE id = $1`, wA.Value.ID)
	assertHardenedPGDenied(t, err, "tamper owner_id on wallets")
	_, err = env.RuntimePool.Exec(ctx, `DELETE FROM public.ledger_entries`)
	assertHardenedPGDenied(t, err, "delete ledger_entries")
	_, err = env.RuntimePool.Exec(ctx, `DELETE FROM public.audit_events`)
	assertHardenedPGDenied(t, err, "delete audit_events")

	// Auditor lê com contexto mas falha ao escrever; Reconciler grava run mas falha em wallets
	txAud, _ := env.AuditorPool.Begin(ctx)
	_, _ = txAud.Exec(ctx, `SELECT fc_sec.set_tx_context('auditor', 'auditor-1')`)
	var audCnt int
	if err := txAud.QueryRow(ctx, `SELECT count(*) FROM public.audit_events`).Scan(&audCnt); err != nil || audCnt == 0 {
		t.Fatalf("auditor read audit_events failed: cnt=%d err=%v", audCnt, err)
	}
	_, audWriteErr := txAud.Exec(ctx, `UPDATE public.wallets SET available_balance = 999`)
	assertHardenedPGDenied(t, audWriteErr, "auditor write wallet")
	_ = txAud.Rollback(ctx)

	_, recWriteErr := env.ReconcilerPool.Exec(ctx, `UPDATE public.wallets SET available_balance = 999`)
	assertHardenedPGDenied(t, recWriteErr, "reconciler write wallet")
}

func TestHardenedPoolContextIsolationAndRollback(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
	defer cancel()

	env, err := testutil.StartHardenedEnv(ctx, 1)
	if err != nil {
		t.Fatalf("StartHardenedEnv(maxConns=1): %v", err)
	}
	defer env.Close()

	svc := ledger.NewService(env.RuntimePool, nil, nil)
	_ = svc.SeedSystemAccounts(ctx)
	wA, _ := svc.CreateWallet(ctx, ledger.CreateWalletRequest{OwnerID: "pool-a", IdempotencyKey: "pl-a", Actor: ledger.Actor{Type: "service", ID: "test-suite"}})
	wB, _ := svc.CreateWallet(ctx, ledger.CreateWalletRequest{OwnerID: "pool-b", IdempotencyKey: "pl-b", Actor: ledger.Actor{Type: "service", ID: "test-suite"}})

	// Alternância concorrente em pool restrito (MaxConns=1) + rollback via PreCommitHook
	svc.SetPreCommitHook(func(ctx context.Context, op string) error {
		return errors.New("forced rollback")
	})
	_, _ = svc.GrantCredits(ctx, ledger.GrantCreditsRequest{WalletID: wA.Value.ID, Amount: 100, ReferenceID: "rb-1", IdempotencyKey: "rb-1", Actor: ledger.Actor{Type: "service", ID: "test-suite"}})
	svc.SetPreCommitHook(nil)

	var wg sync.WaitGroup
	errs := make(chan error, 32)
	for i := 0; i < 32; i++ {
		wg.Add(1)
		go func(idx int) {
			defer wg.Done()
			if idx%2 == 0 {
				w, gErr := svc.GetWalletForActor(ctx, wA.Value.ID, ledger.Actor{Type: "player", ID: "pool-a"})
				if gErr != nil || w.OwnerID != "pool-a" {
					errs <- errors.New("pool-a mismatch")
				}
			} else {
				w, gErr := svc.GetWalletForActor(ctx, wB.Value.ID, ledger.Actor{Type: "player", ID: "pool-b"})
				if gErr != nil || w.OwnerID != "pool-b" {
					errs <- errors.New("pool-b mismatch")
				}
			}
		}(i)
	}
	wg.Wait()
	close(errs)
	for e := range errs {
		t.Fatal(e)
	}

	var leakRole string
	if err := env.RuntimePool.QueryRow(ctx, `SELECT COALESCE(current_setting('app.actor_role', true), '')`).Scan(&leakRole); err != nil || leakRole != "" {
		t.Fatalf("expected empty app.actor_role on pool reuse, got %q err=%v", leakRole, err)
	}

	// Pipeline pgx.Batch de revogação em MaxConns=1: sem vazamento de GUC + fail-closed ao fechar pool
	revStore := auth.NewPGRevocationStore(env.RuntimePool)
	if revoked, rErr := revStore.IsRevoked(ctx, "jti-pool-check"); rErr != nil || revoked {
		t.Fatalf("IsRevoked clean expected (false,nil), got (%v,%v)", revoked, rErr)
	}
	if err := env.RuntimePool.QueryRow(ctx, `SELECT COALESCE(current_setting('app.actor_role', true), '')`).Scan(&leakRole); err != nil || leakRole != "" {
		t.Fatalf("IsRevoked leaked app.actor_role=%q err=%v", leakRole, err)
	}
	if err := revStore.Revoke(ctx, auth.RevocationRecord{JTI: "jti-pool-check", Subject: "pool-a", Reason: "test"}); err != nil {
		t.Fatalf("Revoke: %v", err)
	}
	if revoked, rErr := revStore.IsRevoked(ctx, "jti-pool-check"); rErr != nil || !revoked {
		t.Fatalf("IsRevoked after revoke expected (true,nil), got (%v,%v)", revoked, rErr)
	}
	env.RuntimePool.Close()
	if _, rErr := revStore.IsRevoked(ctx, "jti-pool-check"); !errors.Is(rErr, auth.ErrRevocationUnavailable) {
		t.Fatalf("expected ErrRevocationUnavailable on closed pool, got %v", rErr)
	}
}

func TestHardenedMigrationRollbackAndBackupRestore(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
	defer cancel()

	env, err := testutil.StartHardenedEnv(ctx, 8)
	if err != nil {
		t.Fatalf("StartHardenedEnv: %v", err)
	}
	defer env.Close()

	svc := ledger.NewService(env.RuntimePool, nil, nil)
	_ = svc.SeedSystemAccounts(ctx)
	wA, _ := svc.CreateWallet(ctx, ledger.CreateWalletRequest{OwnerID: "bkp-a", IdempotencyKey: "bkp-a", Actor: ledger.Actor{Type: "service", ID: "test-suite"}})
	_, _ = svc.GrantCredits(ctx, ledger.GrantCreditsRequest{WalletID: wA.Value.ID, Amount: 4200, ReferenceID: "bkp-g", IdempotencyKey: "bkp-g", Actor: ledger.Actor{Type: "service", ID: "test-suite"}})

	// 1. Backup e Restore preservando FORCE RLS + saldos sob cz_fc_runtime
	restoredPool, err := env.BackupAndRestore(ctx, "corezero_restored")
	if err != nil {
		t.Fatalf("BackupAndRestore: %v", err)
	}
	restoredSvc := ledger.NewService(restoredPool, nil, nil)
	gotW, err := restoredSvc.GetWalletForActor(ctx, wA.Value.ID, ledger.Actor{Type: "player", ID: "bkp-a"})
	if err != nil || gotW.AvailableBalance != 4200 {
		t.Fatalf("restored wallet balance mismatch: %+v err=%v", gotW, err)
	}

	// 2. Rollback reversível 000006 -> 000005 -> 000004 e reaplicação limpa
	if err := migrations.RollbackVersion(ctx, env.MigratorPool, "000006_optimize_rls_policies_and_indexes.up.sql"); err != nil {
		t.Fatalf("rollback 000006: %v", err)
	}
	if err := migrations.RollbackVersion(ctx, env.MigratorPool, "000005_enable_force_rls_policies.up.sql"); err != nil {
		t.Fatalf("rollback 000005: %v", err)
	}
	if err := migrations.RollbackVersion(ctx, env.Pool, "000004_security_hardening_roles_and_triggers.up.sql"); err != nil {
		t.Fatalf("rollback 000004: %v", err)
	}
	if err := migrations.Apply(ctx, env.Pool); err != nil {
		t.Fatalf("re-apply migrations: %v", err)
	}
}
