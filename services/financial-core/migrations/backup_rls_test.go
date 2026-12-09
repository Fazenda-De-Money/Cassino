package migrations

import (
	"context"
	"crypto/sha256"
	"encoding/hex"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

type dbCatalogSnapshot struct {
	Schemas     []string
	Tables      []string
	Constraints int
	Indexes     int
	Sequences   int
	Functions   int
	Triggers    int
	Policies    int
	Grants      int
	ForcePub    int
	ForcePres   int
	RowCounts   map[string]int
	RowHashes   map[string]string
	IdentityCnt map[string]int
}

func collectBackupSnapshot(ctx context.Context, t *testing.T, pool *pgxpool.Pool) dbCatalogSnapshot {
	t.Helper()
	snap := dbCatalogSnapshot{
		RowCounts:   make(map[string]int),
		RowHashes:   make(map[string]string),
		IdentityCnt: make(map[string]int),
	}
	loadStrings := func(q string) []string {
		rows, err := pool.Query(ctx, q)
		if err != nil {
			t.Fatalf("query strings %q: %v", q, err)
		}
		defer rows.Close()
		var out []string
		for rows.Next() {
			var s string
			if err := rows.Scan(&s); err != nil {
				t.Fatalf("scan string: %v", err)
			}
			out = append(out, s)
		}
		slices.Sort(out)
		return out
	}

	snap.Schemas = loadStrings(`SELECT schema_name FROM information_schema.schemata WHERE schema_name IN ('public','presentation','fc_sec')`)
	snap.Tables = loadStrings(`SELECT table_schema || '.' || table_name FROM information_schema.tables WHERE table_schema IN ('public','presentation') AND table_type='BASE TABLE'`)

	queries := []struct {
		dst *int
		sql string
	}{
		{&snap.Constraints, `SELECT count(*) FROM pg_constraint c JOIN pg_namespace n ON n.oid=c.connamespace WHERE n.nspname IN ('public','presentation')`},
		{&snap.Indexes, `SELECT count(*) FROM pg_indexes WHERE schemaname IN ('public','presentation')`},
		{&snap.Sequences, `SELECT count(*) FROM information_schema.sequences WHERE sequence_schema IN ('public','presentation')`},
		{&snap.Functions, `SELECT count(*) FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace WHERE n.nspname IN ('public','fc_sec')`},
		{&snap.Triggers, `SELECT count(*) FROM information_schema.triggers WHERE trigger_schema IN ('public','presentation')`},
		{&snap.Policies, `SELECT count(*) FROM pg_policies WHERE schemaname IN ('public','presentation')`},
		{&snap.Grants, `SELECT count(*) FROM information_schema.role_table_grants WHERE table_schema IN ('public','presentation')`},
		{&snap.ForcePub, `SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' AND c.relrowsecurity AND c.relforcerowsecurity`},
		{&snap.ForcePres, `SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='presentation' AND c.relkind='r' AND c.relrowsecurity AND c.relforcerowsecurity`},
	}
	for _, q := range queries {
		if err := pool.QueryRow(ctx, q.sql).Scan(q.dst); err != nil {
			t.Fatalf("snapshot count %q: %v", q.sql, err)
		}
	}

	tables := []struct {
		name string
		ord  string
	}{
		{"public.accounts", "id::text"},
		{"public.wallets", "id::text"},
		{"public.ledger_transactions", "id::text"},
		{"public.ledger_entries", "id::text"},
		{"public.wallet_reservations", "id::text"},
		{"public.idempotency_keys", "operation || ':' || key"},
		{"public.outbox_events", "id::text"},
		{"public.reconciliation_runs", "id::text"},
		{"public.audit_events", "id::text"},
		{"public.revoked_tokens", "jti"},
		{"presentation.demo_catalog_entries", "id::text"},
		{"presentation.asset_references", "id::text"},
	}
	for _, tbl := range tables {
		var cnt int
		if err := pool.QueryRow(ctx, fmt.Sprintf(`SELECT count(*) FROM %s`, tbl.name)).Scan(&cnt); err != nil {
			t.Fatalf("count %s: %v", tbl.name, err)
		}
		snap.RowCounts[tbl.name] = cnt

		rows, err := pool.Query(ctx, fmt.Sprintf(`SELECT to_jsonb(t)::text FROM %s t ORDER BY %s`, tbl.name, tbl.ord))
		if err != nil {
			t.Fatalf("hash query %s: %v", tbl.name, err)
		}
		h := sha256.New()
		for rows.Next() {
			var line string
			if err := rows.Scan(&line); err != nil {
				t.Fatalf("scan hash row %s: %v", tbl.name, err)
			}
			_, _ = h.Write([]byte(line))
			_, _ = h.Write([]byte{'\n'})
		}
		rows.Close()
		snap.RowHashes[tbl.name] = hex.EncodeToString(h.Sum(nil))
	}

	idRows, err := pool.Query(ctx, `SELECT owner_id, count(*) FROM public.wallets GROUP BY owner_id`)
	if err != nil {
		t.Fatalf("identity counts: %v", err)
	}
	defer idRows.Close()
	for idRows.Next() {
		var oid string
		var cnt int
		if err := idRows.Scan(&oid, &cnt); err != nil {
			t.Fatalf("scan identity count: %v", err)
		}
		snap.IdentityCnt[oid] = cnt
	}
	return snap
}

func TestBackupRoleDumpAndRestorePreservesRowsAndForceRLS(t *testing.T) {
	for _, bin := range []string{"pg_dump", "pg_restore"} {
		if _, err := exec.LookPath(bin); err != nil {
			t.Skipf("%s not found in PATH", bin)
		}
	}

	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	t.Cleanup(cancel)

	port, adminPass, pool := startDisposablePG17(t, "corezero", "corezero_restored")
	portStr := strconv.Itoa(port)

	if err := Apply(ctx, pool); err != nil {
		t.Fatalf("Apply 10 migrations: %v", err)
	}

	backupPass := randomTestSecret(t)
	roPass := randomTestSecret(t)
	rtPass := randomTestSecret(t)
	if _, err := RotateRolePasswordsFromEnv(ctx, pool, func(k string) string {
		switch k {
		case "CZ_FC_BACKUP_PASSWORD":
			return backupPass
		case "CZ_FC_READONLY_PASSWORD":
			return roPass
		case "CZ_FC_RUNTIME_PASSWORD":
			return rtPass
		default:
			return ""
		}
	}); err != nil {
		t.Fatalf("rotate backup/readonly/runtime passwords: %v", err)
	}

	var bkpSuper, bkpBypass bool
	if err := pool.QueryRow(ctx, `SELECT rolsuper, rolbypassrls FROM pg_roles WHERE rolname='cz_fc_backup'`).Scan(&bkpSuper, &bkpBypass); err != nil {
		t.Fatalf("inspect cz_fc_backup: %v", err)
	}
	if bkpSuper || bkpBypass {
		t.Fatalf("cz_fc_backup must not have SUPERUSER or BYPASSRLS (super=%v bypass=%v)", bkpSuper, bkpBypass)
	}

	// Semear TODAS as 12 tabelas FORCE RLS com múltiplas identidades sintéticas (house, player-alpha, player-beta).
	if _, err := pool.Exec(ctx, `
		BEGIN;
		SELECT fc_sec.set_tx_context('system', 'backup-seed');
		INSERT INTO public.accounts (id, code, name, account_type, currency, allow_negative, status) VALUES
			('10000000-0000-4000-8000-000000000001', 'system:house:FCRED', 'House Reserve', 'ASSET', 'FCRED', true, 'ACTIVE'),
			('10000000-0000-4000-8000-000000000002', 'player:player-alpha:FCRED', 'Alpha Account', 'LIABILITY', 'FCRED', false, 'ACTIVE'),
			('10000000-0000-4000-8000-000000000003', 'player:player-beta:FCRED', 'Beta Account', 'LIABILITY', 'FCRED', false, 'ACTIVE');
		INSERT INTO public.wallets (id, account_id, owner_id, owner_type, currency, available_balance, reserved_balance, status) VALUES
			('20000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', 'system:house', 'SYSTEM', 'FCRED', -1500, 0, 'ACTIVE'),
			('20000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000002', 'player-alpha', 'PLAYER', 'FCRED', 800, 200, 'ACTIVE'),
			('20000000-0000-4000-8000-000000000003', '10000000-0000-4000-8000-000000000003', 'player-beta', 'PLAYER', 'FCRED', 500, 0, 'ACTIVE');
		INSERT INTO public.ledger_transactions (id, transaction_type, reference_id, idempotency_key, description) VALUES
			('30000000-0000-4000-8000-000000000001', 'CREDIT_GRANT', 'ref-bkp-1', 'idem-bkp-1', 'Synthetic Grant Alpha'),
			('30000000-0000-4000-8000-000000000002', 'CREDIT_GRANT', 'ref-bkp-2', 'idem-bkp-2', 'Synthetic Grant Beta');
		INSERT INTO public.ledger_entries (entry_uid, transaction_id, account_id, wallet_id, direction, amount, currency, balance_after) VALUES
			('40000000-0000-4000-8000-000000000001', '30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'DEBIT', 1000, 'FCRED', -1000),
			('40000000-0000-4000-8000-000000000002', '30000000-0000-4000-8000-000000000001', '10000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000002', 'CREDIT', 1000, 'FCRED', 1000),
			('40000000-0000-4000-8000-000000000003', '30000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000001', 'DEBIT', 500, 'FCRED', -1500),
			('40000000-0000-4000-8000-000000000004', '30000000-0000-4000-8000-000000000002', '10000000-0000-4000-8000-000000000003', '20000000-0000-4000-8000-000000000003', 'CREDIT', 500, 'FCRED', 500);
		INSERT INTO public.wallet_reservations (id, source_wallet_id, destination_wallet_id, amount, captured_amount, currency, status, reference_id, idempotency_key, expires_at) VALUES
			('50000000-0000-4000-8000-000000000001', '20000000-0000-4000-8000-000000000002', '20000000-0000-4000-8000-000000000001', 200, 0, 'FCRED', 'PENDING', 'resv-alpha-1', 'idem-resv-alpha-1', now() + interval '1 hour');
		INSERT INTO public.idempotency_keys (operation, key, request_hash, status, response_status) VALUES
			('grant', 'idem-bkp-1', 'hash-alpha', 'COMPLETED', 201),
			('grant', 'idem-bkp-2', 'hash-beta', 'COMPLETED', 201);
		INSERT INTO public.outbox_events (event_uid, aggregate_type, aggregate_id, event_type, payload) VALUES
			('60000000-0000-4000-8000-000000000001', 'wallet', '20000000-0000-4000-8000-000000000002', 'CREDIT_GRANTED', '{"owner":"player-alpha"}'),
			('60000000-0000-4000-8000-000000000002', 'wallet', '20000000-0000-4000-8000-000000000003', 'CREDIT_GRANTED', '{"owner":"player-beta"}');
		INSERT INTO public.reconciliation_runs (id, status, wallets_checked, transactions_checked, reservations_checked, total_debits, total_credits) VALUES
			('70000000-0000-4000-8000-000000000001', 'PASSED', 3, 2, 1, 1500, 1500);
		INSERT INTO public.audit_events (event_uid, actor_type, actor_id, action, entity_type, entity_id, after_state) VALUES
			('80000000-0000-4000-8000-000000000001', 'system', 'backup-seed', 'SEED_ALPHA', 'wallet', 'player-alpha', '{"balance":800}'),
			('80000000-0000-4000-8000-000000000002', 'system', 'backup-seed', 'SEED_BETA', 'wallet', 'player-beta', '{"balance":500}');
		INSERT INTO public.revoked_tokens (jti, subject, reason, revoked_by, expires_at) VALUES
			('jti-bkp-1', 'player-alpha', 'logout', 'pam', now() + interval '1 hour');
		INSERT INTO presentation.demo_catalog_entries (id, slug, name, category, local_route) VALUES
			('90000000-0000-4000-8000-000000000001', 'backup-check', 'Backup Check', 'SLOTS', '/demos/backup-check');
		INSERT INTO presentation.asset_references (id, demo_entry_id, asset_key, asset_kind, relative_path, sha256_hex, byte_size) VALUES
			('91000000-0000-4000-8000-000000000001', '90000000-0000-4000-8000-000000000001', 'cover', 'image', 'assets/cover.webp', 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa', 1024);
		COMMIT;
	`); err != nil {
		t.Fatalf("seed 12 FORCE RLS tables: %v", err)
	}

	before := collectBackupSnapshot(ctx, t, pool)

	dumpDir := t.TempDir()
	dumpPath := filepath.Join(dumpDir, "cz_backup.dump")
	dumpFile, err := os.OpenFile(dumpPath, os.O_CREATE|os.O_WRONLY|os.O_TRUNC, 0o600)
	if err != nil {
		t.Fatalf("create protected dump file: %v", err)
	}
	_ = dumpFile.Close()

	dumpCmd := exec.CommandContext(ctx, "pg_dump", "-h", "127.0.0.1", "-p", portStr, "-U", "cz_fc_backup", "--enable-row-security", "-Fc", "-f", dumpPath, "corezero")
	dumpCmd.Env = append(os.Environ(), "PGPASSWORD="+backupPass)
	dumpOut, err := dumpCmd.CombinedOutput()
	if err != nil {
		t.Fatalf("pg_dump as cz_fc_backup: %v: %s", err, string(dumpOut))
	}
	if strings.Contains(string(dumpOut), backupPass) {
		t.Fatal("pg_dump output leaked backup password")
	}
	if st, err := os.Stat(dumpPath); err != nil || st.Mode().Perm() != 0o600 {
		t.Fatalf("expected dump file mode 0600, got %v err=%v", st.Mode().Perm(), err)
	}

	// Outras roles não podem fazer dump nem ler dados multi-tenant sem contexto.
	for _, tc := range []struct{ user, pass string }{
		{"cz_fc_runtime", rtPass},
		{"cz_fc_readonly", roPass},
	} {
		deniedDump := exec.CommandContext(ctx, "pg_dump", "-h", "127.0.0.1", "-p", portStr, "-U", tc.user, "--enable-row-security", "-Fc", "-f", filepath.Join(dumpDir, tc.user+".dump"), "corezero")
		deniedDump.Env = append(os.Environ(), "PGPASSWORD="+tc.pass)
		if err := deniedDump.Run(); err == nil {
			t.Fatalf("role %s unexpectedly succeeded full pg_dump", tc.user)
		}
	}

	restCmd := exec.CommandContext(ctx, "pg_restore", "-h", "127.0.0.1", "-p", portStr, "-U", "postgres", "-d", "corezero_restored", dumpPath)
	restCmd.Env = append(os.Environ(), "PGPASSWORD="+adminPass)
	if out, err := restCmd.CombinedOutput(); err != nil {
		t.Fatalf("pg_restore: %v: %s", err, string(out))
	}

	restoredPool, err := pgxpool.New(ctx, fmt.Sprintf("postgres://postgres:%s@127.0.0.1:%d/corezero_restored?sslmode=disable", adminPass, port))
	if err != nil {
		t.Fatalf("restoredPool: %v", err)
	}
	defer restoredPool.Close()

	after := collectBackupSnapshot(ctx, t, restoredPool)
	if !slices.Equal(before.Schemas, after.Schemas) || !slices.Equal(before.Tables, after.Tables) {
		t.Fatalf("schemas/tables mismatch: before=%v/%v after=%v/%v", before.Schemas, before.Tables, after.Schemas, after.Tables)
	}
	if before.Constraints != after.Constraints || before.Indexes != after.Indexes || before.Sequences != after.Sequences ||
		before.Functions != after.Functions || before.Triggers != after.Triggers || before.Policies != after.Policies ||
		before.Grants != after.Grants || before.ForcePub != 10 || after.ForcePub != 10 || before.ForcePres != 2 || after.ForcePres != 2 {
		t.Fatalf("catalog metadata mismatch: before=%+v after=%+v", before, after)
	}
	for tbl, cnt := range before.RowCounts {
		if cnt == 0 || after.RowCounts[tbl] != cnt || after.RowHashes[tbl] != before.RowHashes[tbl] {
			t.Fatalf("data parity mismatch for %s: before=(%d,%s) after=(%d,%s)", tbl, cnt, before.RowHashes[tbl], after.RowCounts[tbl], after.RowHashes[tbl])
		}
	}
	for owner, cnt := range before.IdentityCnt {
		if after.IdentityCnt[owner] != cnt {
			t.Fatalf("identity row parity mismatch for %s: before=%d after=%d", owner, cnt, after.IdentityCnt[owner])
		}
	}

	// Confirma cz_fc_readonly negado sem contexto no banco restaurado.
	roPool, err := pgxpool.New(ctx, fmt.Sprintf("postgres://cz_fc_readonly:%s@127.0.0.1:%d/corezero_restored?sslmode=disable", roPass, port))
	if err != nil {
		t.Fatalf("roPool: %v", err)
	}
	defer roPool.Close()
	var roCount int
	if err := roPool.QueryRow(ctx, `SELECT count(*) FROM public.wallets`).Scan(&roCount); err != nil || roCount != 0 {
		t.Fatalf("cz_fc_readonly without context must see 0 rows, got %d err=%v", roCount, err)
	}
}
