package securitylab_test

import (
	"context"
	"errors"
	"fmt"
	"os"
	"strings"
	"testing"
	"time"

	"github.com/core-zero/financial-core/security-lab/rls"
	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgconn"
	"github.com/jackc/pgx/v5/pgxpool"
)

var errTestRollback = errors.New("intentional test rollback")

func labDSN(envKey, role, dbName string) string {
	if v := strings.TrimSpace(os.Getenv(envKey)); v != "" {
		return v
	}
	host := envOr("SEC_LAB_PGHOST", "127.0.0.1")
	port := envOr("SEC_LAB_PGPORT", "5435")
	db := envOr("SEC_LAB_PGDB", "corezero_sec_lab")
	if dbName != "" {
		db = dbName
	}
	labCredential := envOr("SEC_LAB_ROLE_PASS", "cz-lab-scram-05b-local")
	return fmt.Sprintf("postgres://%s:%s@%s:%s/%s?sslmode=disable", role, labCredential, host, port, db)
}

func envOr(key, fallback string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return fallback
}

func newLabPool(t *testing.T, dsn string, maxConns int32) *pgxpool.Pool {
	t.Helper()
	cfg, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		t.Fatalf("parse lab dsn: %v", err)
	}
	if maxConns > 0 {
		cfg.MaxConns = maxConns
	}
	ctx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
	defer cancel()
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		t.Fatalf("connect lab pg17 (%s): %v", cfg.ConnConfig.User, err)
	}
	if err := pool.Ping(ctx); err != nil {
		pool.Close()
		t.Fatalf("ping lab pg17 (%s): %v", cfg.ConnConfig.User, err)
	}
	t.Cleanup(pool.Close)
	return pool
}

func queryCount(ctx context.Context, tx pgx.Tx, sqlQuery string, args ...any) (int, error) {
	var n int
	err := tx.QueryRow(ctx, sqlQuery, args...).Scan(&n)
	return n, err
}

func assertPGRejected(t *testing.T, err error, opDesc string) {
	t.Helper()
	if err == nil {
		t.Fatalf("expected PostgreSQL error for %s, got nil", opDesc)
	}
	var pgErr *pgconn.PgError
	if errors.As(err, &pgErr) {
		return
	}
	t.Fatalf("expected *pgconn.PgError for %s, got %T: %v", opDesc, err, err)
}

func expectRejectedWithCtx(t *testing.T, ctx context.Context, pool *pgxpool.Pool, tc *rls.TxContext, sqlStmt, opDesc string) {
	t.Helper()
	run := func(tx pgx.Tx) error {
		_, err := tx.Exec(ctx, sqlStmt)
		return err
	}
	var err error
	if tc == nil {
		err = rls.WithAnonymousTx(ctx, pool, run)
	} else {
		err = rls.WithTxContext(ctx, pool, *tc, run)
	}
	assertPGRejected(t, err, opDesc)
}

func TestRLSMatrixAll8Identities(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
	defer cancel()

	appPool := newLabPool(t, labDSN("SEC_LAB_APP_DSN", "cz_app_runtime", ""), 4)
	ledgerPool := newLabPool(t, labDSN("SEC_LAB_LEDGER_DSN", "cz_ledger_writer", ""), 2)

	// 1. ANONYMOUS (sem contexto): 0 linhas em todas as tabelas
	err := rls.WithAnonymousTx(ctx, appPool, func(tx pgx.Tx) error {
		tables := []string{
			"sec_lab.player_profiles", "sec_lab.player_preferences", "sec_lab.player_history",
			"sec_lab.test_sessions", "sec_lab.admin_records", "sec_lab.lab_wallets",
			"sec_lab.lab_ledger_entries", "sec_lab.lab_audit_events",
		}
		for _, tbl := range tables {
			n, err := queryCount(ctx, tx, "SELECT count(*) FROM "+tbl)
			if err != nil || n != 0 {
				t.Fatalf("ANONYMOUS %s count=%d err=%v, want 0", tbl, n, err)
			}
		}
		return nil
	})
	if err != nil {
		t.Fatalf("anonymous tx failed: %v", err)
	}

	// 2 & 3. PLAYER_A e PLAYER_B: apenas seus próprios dados, zero acesso administrativo/auditoria
	for _, owner := range []string{"player_a", "player_b"} {
		tc := rls.TxContext{ActorID: owner, ActorRole: rls.RolePlayer, SessionAud: rls.AudPlayerBFF}
		if err := rls.WithTxContext(ctx, appPool, tc, func(tx pgx.Tx) error {
			if n, err := queryCount(ctx, tx, `SELECT count(*) FROM sec_lab.player_profiles`); err != nil || n != 1 {
				t.Fatalf("%s profiles count=%d err=%v", owner, n, err)
			}
			if n, err := queryCount(ctx, tx, `SELECT count(*) FROM sec_lab.admin_records`); err != nil || n != 0 {
				t.Fatalf("%s admin_records count=%d err=%v", owner, n, err)
			}
			if n, err := queryCount(ctx, tx, `SELECT count(*) FROM sec_lab.lab_audit_events`); err != nil || n != 0 {
				t.Fatalf("%s lab_audit_events count=%d err=%v", owner, n, err)
			}
			return nil
		}); err != nil {
			t.Fatalf("%s matrix failed: %v", owner, err)
		}
	}

	// 4..7. SUPPORT, OPERATOR, AUDITOR, ACCESS_ADMIN com contexto admin + MFA
	cases := []struct {
		name     string
		tc       rls.TxContext
		wantAud  int
		wantHist int
		wantLedg int
	}{
		{"SUPPORT", rls.TxContext{ActorID: "support_01", ActorRole: rls.RoleSupport, SessionAud: rls.AudAdminAPI, MFAVerified: true}, 0, 3, 0},
		{"OPERATOR", rls.TxContext{ActorID: "operator_01", ActorRole: rls.RoleOperator, SessionAud: rls.AudAdminAPI, MFAVerified: true}, 0, 3, 4},
		{"AUDITOR", rls.TxContext{ActorID: "auditor_01", ActorRole: rls.RoleAuditor, SessionAud: rls.AudAdminAPI, MFAVerified: true}, 1, 3, 4},
		{"ACCESS_ADMIN", rls.TxContext{ActorID: "access_admin_01", ActorRole: rls.RoleAccessAdmin, SessionAud: rls.AudAdminAPI, MFAVerified: true}, 1, 0, 0},
	}
	for _, tc := range cases {
		if err := rls.WithTxContext(ctx, appPool, tc.tc, func(tx pgx.Tx) error {
			nAud, _ := queryCount(ctx, tx, `SELECT count(*) FROM sec_lab.lab_audit_events`)
			nHist, _ := queryCount(ctx, tx, `SELECT count(*) FROM sec_lab.player_history`)
			nLedg, _ := queryCount(ctx, tx, `SELECT count(*) FROM sec_lab.lab_ledger_entries`)
			nAdm, _ := queryCount(ctx, tx, `SELECT count(*) FROM sec_lab.admin_records`)
			if nAud < tc.wantAud || (tc.wantAud == 0 && nAud != 0) || nHist != tc.wantHist || nLedg != tc.wantLedg || nAdm != 2 {
				t.Fatalf("%s matrix mismatch: aud=%d hist=%d ledg=%d adm=%d", tc.name, nAud, nHist, nLedg, nAdm)
			}
			return nil
		}); err != nil {
			t.Fatalf("%s tx failed: %v", tc.name, err)
		}
	}

	// 8. INTERNAL_SERVICE via cz_ledger_writer
	svcCtx := rls.TxContext{ActorID: "svc:financial-core", ActorRole: rls.RoleInternalService, SessionAud: rls.AudFinancialCore}
	if err := rls.WithTxContext(ctx, ledgerPool, svcCtx, func(tx pgx.Tx) error {
		nLedg, err := queryCount(ctx, tx, `SELECT count(*) FROM sec_lab.lab_ledger_entries`)
		if err != nil || nLedg < 4 {
			t.Fatalf("INTERNAL_SERVICE ledger count=%d err=%v", nLedg, err)
		}
		return nil
	}); err != nil {
		t.Fatalf("INTERNAL_SERVICE tx failed: %v", err)
	}
}

func TestPlayerACannotReadOrAlterPlayerB(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	appPool := newLabPool(t, labDSN("SEC_LAB_APP_DSN", "cz_app_runtime", ""), 2)
	playerA := rls.TxContext{ActorID: "player_a", ActorRole: rls.RolePlayer, SessionAud: rls.AudPlayerBFF}

	err := rls.WithTxContext(ctx, appPool, playerA, func(tx pgx.Tx) error {
		if n, err := queryCount(ctx, tx, `SELECT count(*) FROM sec_lab.player_profiles WHERE owner_id = 'player_b'`); err != nil || n != 0 {
			t.Fatalf("Player A leu perfil B: n=%d err=%v", n, err)
		}
		if n, err := queryCount(ctx, tx, `SELECT count(*) FROM sec_lab.lab_wallets WHERE owner_id = 'player_b'`); err != nil || n != 0 {
			t.Fatalf("Player A leu carteira B: n=%d err=%v", n, err)
		}
		tag, err := tx.Exec(ctx, `UPDATE sec_lab.player_preferences SET theme = 'emerald-light' WHERE owner_id = 'player_b'`)
		if err != nil || tag.RowsAffected() != 0 {
			t.Fatalf("Player A alterou preferencias B: rows=%d err=%v", tag.RowsAffected(), err)
		}
		return nil
	})
	if err != nil {
		t.Fatalf("unexpected tx error: %v", err)
	}

	expectRejectedWithCtx(t, ctx, appPool, &playerA,
		`INSERT INTO sec_lab.player_preferences (id, owner_id, theme) VALUES ('cccccccc-1111-4111-8111-111111111111', 'player_b', 'emerald-light')`,
		"Player A forged INSERT for player_b")
}

func TestMissingContextDeniesAccess(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	appPool := newLabPool(t, labDSN("SEC_LAB_APP_DSN", "cz_app_runtime", ""), 2)

	expectRejectedWithCtx(t, ctx, appPool, nil,
		`INSERT INTO sec_lab.player_preferences (id, owner_id) VALUES ('dddddddd-1111-4111-8111-111111111111', 'player_a')`,
		"INSERT without context")
	expectRejectedWithCtx(t, ctx, appPool, nil,
		`SELECT sec_app.admin_set_account_role('player_b', 'SUPPORT', 'sem contexto', 'corr-0')`,
		"admin_set_account_role without context")

	noMFA := rls.TxContext{ActorID: "support_01", ActorRole: rls.RoleSupport, SessionAud: rls.AudAdminAPI, MFAVerified: false}
	if err := rls.WithTxContext(ctx, appPool, noMFA, func(tx pgx.Tx) error {
		if n, err := queryCount(ctx, tx, `SELECT count(*) FROM sec_lab.admin_records`); err != nil || n != 0 {
			t.Fatalf("SUPPORT without MFA read admin_records=%d err=%v", n, err)
		}
		return nil
	}); err != nil {
		t.Fatalf("noMFA check failed: %v", err)
	}
}

func TestOwnerIDAndRoleTamperingRejected(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	appPool := newLabPool(t, labDSN("SEC_LAB_APP_DSN", "cz_app_runtime", ""), 2)

	playerA := rls.TxContext{ActorID: "player_a", ActorRole: rls.RolePlayer, SessionAud: rls.AudPlayerBFF}
	expectRejectedWithCtx(t, ctx, appPool, &playerA, `UPDATE sec_lab.player_profiles SET owner_id = 'player_b' WHERE owner_id = 'player_a'`, "tamper owner_id on profiles")
	expectRejectedWithCtx(t, ctx, appPool, &playerA, `UPDATE sec_lab.player_profiles SET account_role = 'ACCESS_ADMIN' WHERE owner_id = 'player_a'`, "tamper account_role directly")
	expectRejectedWithCtx(t, ctx, appPool, &playerA, `UPDATE sec_lab.player_preferences SET owner_id = 'player_b' WHERE owner_id = 'player_a'`, "tamper owner_id on preferences")
	expectRejectedWithCtx(t, ctx, appPool, &playerA, `SELECT sec_app.admin_set_account_role('player_a', 'ACCESS_ADMIN', 'auto-elevacao', 'corr-1')`, "player calling admin_set_account_role")

	accessAdmin := rls.TxContext{ActorID: "access_admin_01", ActorRole: rls.RoleAccessAdmin, SessionAud: rls.AudAdminAPI, MFAVerified: true}
	expectRejectedWithCtx(t, ctx, appPool, &accessAdmin, `SELECT sec_app.admin_set_account_role('access_admin_01', 'OPERATOR', 'auto-mutacao bloqueada', 'corr-2')`, "access_admin self modification")

	err := rls.WithTxContext(ctx, appPool, accessAdmin, func(tx pgx.Tx) error {
		if _, err := tx.Exec(ctx, `SELECT sec_app.admin_set_account_role('player_b', 'SUPPORT', 'Aprovacao dupla sintetica 05B', 'corr-3')`); err != nil {
			t.Fatalf("authorized admin_set_account_role failed: %v", err)
		}
		var newRole string
		if err := tx.QueryRow(ctx, `SELECT account_role FROM sec_lab.player_profiles WHERE owner_id = 'player_b'`).Scan(&newRole); err != nil || newRole != "SUPPORT" {
			t.Fatalf("expected player_b updated to SUPPORT in tx, got %q err=%v", newRole, err)
		}
		return errTestRollback
	})
	if !errors.Is(err, errTestRollback) {
		t.Fatalf("expected intentional rollback, got %v", err)
	}
}

func TestNoDirectLedgerWriteAndImmutability(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	appPool := newLabPool(t, labDSN("SEC_LAB_APP_DSN", "cz_app_runtime", ""), 2)
	ledgerPool := newLabPool(t, labDSN("SEC_LAB_LEDGER_DSN", "cz_ledger_writer", ""), 2)

	for _, tc := range []rls.TxContext{
		{ActorID: "player_a", ActorRole: rls.RolePlayer, SessionAud: rls.AudPlayerBFF},
		{ActorID: "access_admin_01", ActorRole: rls.RoleAccessAdmin, SessionAud: rls.AudAdminAPI, MFAVerified: true},
	} {
		expectRejectedWithCtx(t, ctx, appPool, &tc, `INSERT INTO sec_lab.lab_ledger_entries (tx_id, wallet_id, owner_id, direction, amount, balance_after) VALUES ('e0000000-0000-4000-8000-000000000001', '91111111-1111-4111-8111-111111111111', 'player_a', 'CREDIT', 1000, 52000)`, tc.ActorRole+" direct INSERT on ledger")
		expectRejectedWithCtx(t, ctx, appPool, &tc, `UPDATE sec_lab.lab_wallets SET available_balance = 999999 WHERE owner_id = 'player_a'`, tc.ActorRole+" direct UPDATE on wallet")
	}

	svcCtx := rls.TxContext{ActorID: "svc:financial-core", ActorRole: rls.RoleInternalService, SessionAud: rls.AudFinancialCore}
	err := rls.WithTxContext(ctx, ledgerPool, svcCtx, func(tx pgx.Tx) error {
		if _, err := tx.Exec(ctx, `INSERT INTO sec_lab.lab_ledger_entries (tx_id, wallet_id, owner_id, direction, amount, balance_after) VALUES ('e0000000-0000-4000-8000-000000000002', '91111111-1111-4111-8111-111111111111', 'player_a', 'CREDIT', 100, 51100)`); err != nil {
			t.Fatalf("ledger_writer append failed: %v", err)
		}
		return errTestRollback
	})
	if !errors.Is(err, errTestRollback) {
		t.Fatalf("expected intentional rollback, got %v", err)
	}
	expectRejectedWithCtx(t, ctx, ledgerPool, &svcCtx, `UPDATE sec_lab.lab_ledger_entries SET amount = 1 WHERE owner_id = 'player_a'`, "immutable ledger UPDATE")
	expectRejectedWithCtx(t, ctx, ledgerPool, &svcCtx, `DELETE FROM sec_lab.lab_audit_events`, "immutable audit DELETE")
}

func TestForceRLSAndDatabaseHardening(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	ownerProbe := newLabPool(t, labDSN("SEC_LAB_OWNER_PROBE_DSN", "cz_lab_owner_probe", ""), 2)
	supportPool := newLabPool(t, labDSN("SEC_LAB_SUPPORT_DSN", "cz_support_ro", ""), 2)

	// 1. Dona literal da tabela (SET LOCAL ROLE cz_owner) sofre FORCE RLS sem contexto valido
	if err := rls.WithAnonymousTx(ctx, ownerProbe, func(tx pgx.Tx) error {
		if _, err := tx.Exec(ctx, `SET LOCAL ROLE cz_owner`); err != nil {
			t.Fatalf("assume cz_owner failed: %v", err)
		}
		n, err := queryCount(ctx, tx, `SELECT count(*) FROM sec_lab.player_profiles`)
		if err != nil || n != 0 {
			t.Fatalf("table owner cz_owner without admin context saw %d rows (err=%v), FORCE RLS failed", n, err)
		}
		var forceCount, unsafeRoles, definerNoSearch int
		if err := tx.QueryRow(ctx, `SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='sec_lab' AND c.relkind='r' AND c.relrowsecurity AND c.relforcerowsecurity`).Scan(&forceCount); err != nil || forceCount != 8 {
			t.Fatalf("expected 8 FORCE RLS tables, got %d err=%v", forceCount, err)
		}
		if err := tx.QueryRow(ctx, `SELECT count(*) FROM pg_roles WHERE rolname LIKE 'cz_%' AND (rolsuper OR rolbypassrls OR rolcreatedb OR rolcreaterole)`).Scan(&unsafeRoles); err != nil || unsafeRoles != 0 {
			t.Fatalf("expected 0 privileged cz_* roles, got %d err=%v", unsafeRoles, err)
		}
		if err := tx.QueryRow(ctx, `SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname IN ('sec_app','sec_lab') AND p.prosecdef AND (p.proconfig IS NULL OR NOT ('search_path=""' = ANY(p.proconfig)))`).Scan(&definerNoSearch); err != nil || definerNoSearch != 0 {
			t.Fatalf("found SECURITY DEFINER without search_path='': %d err=%v", definerNoSearch, err)
		}
		return nil
	}); err != nil {
		t.Fatalf("hardening check failed: %v", err)
	}

	// 2. View security_invoker respeita RLS de cz_support_ro
	if err := rls.WithAnonymousTx(ctx, supportPool, func(tx pgx.Tx) error {
		n, err := queryCount(ctx, tx, `SELECT count(*) FROM sec_lab.v_support_player_summary`)
		if err != nil || n != 0 {
			t.Fatalf("support view without MFA context leaked %d rows (err=%v)", n, err)
		}
		return nil
	}); err != nil {
		t.Fatalf("support view anonymous check failed: %v", err)
	}
}
