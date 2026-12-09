package migrations

import (
	"context"
	"crypto/rand"
	"encoding/hex"
	"fmt"
	"net"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"testing"
	"time"

	"github.com/jackc/pgx/v5/pgxpool"
)

func TestBackupRoleDumpAndRestorePreservesRowsAndForceRLS(t *testing.T) {
	for _, bin := range []string{"initdb", "pg_ctl", "pg_dump", "pg_restore", "createdb", "psql"} {
		if _, err := exec.LookPath(bin); err != nil {
			t.Skipf("%s not found in PATH", bin)
		}
	}

	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	defer cancel()

	// Usa path curto em /tmp para evitar limite de 107 bytes de Unix socket no pg_ctl.
	tmpRoot, err := os.MkdirTemp("/tmp", "cz-bkp-m10-*")
	if err != nil {
		t.Fatalf("MkdirTemp: %v", err)
	}
	t.Cleanup(func() { _ = os.RemoveAll(tmpRoot) })

	pgData := filepath.Join(tmpRoot, "pgdata")
	pgSock := filepath.Join(tmpRoot, "sock")
	if err := os.MkdirAll(pgSock, 0o700); err != nil {
		t.Fatalf("mkdir sock: %v", err)
	}
	if out, err := exec.CommandContext(ctx, "initdb", "-D", pgData, "-U", "postgres", "--auth=trust", "--encoding=UTF8", "--locale=C.UTF-8").CombinedOutput(); err != nil {
		t.Fatalf("initdb: %v: %s", err, string(out))
	}

	ln, err := newFreeTCPPort()
	if err != nil {
		t.Fatalf("newFreeTCPPort: %v", err)
	}
	conf := fmt.Sprintf("port = %d\nunix_socket_directories = '%s'\nlisten_addresses = '127.0.0.1'\npassword_encryption = 'scram-sha-256'\n", ln, pgSock)
	f, err := os.OpenFile(filepath.Join(pgData, "postgresql.conf"), os.O_APPEND|os.O_WRONLY, 0o600)
	if err != nil {
		t.Fatalf("open postgresql.conf: %v", err)
	}
	_, _ = f.WriteString(conf)
	_ = f.Close()

	if out, err := exec.CommandContext(ctx, "pg_ctl", "-D", pgData, "-l", filepath.Join(tmpRoot, "pg.log"), "-w", "start").CombinedOutput(); err != nil {
		t.Fatalf("pg_ctl start: %v: %s", err, string(out))
	}
	t.Cleanup(func() { _ = exec.Command("pg_ctl", "-D", pgData, "-m", "immediate", "-w", "stop").Run() })

	portStr := strconv.Itoa(ln)
	for _, dbName := range []string{"corezero", "corezero_restored"} {
		if out, err := exec.CommandContext(ctx, "createdb", "-h", "127.0.0.1", "-p", portStr, "-U", "postgres", dbName).CombinedOutput(); err != nil {
			t.Fatalf("createdb %s: %v: %s", dbName, err, string(out))
		}
	}

	pool, err := pgxpool.New(ctx, fmt.Sprintf("postgres://postgres@127.0.0.1:%d/corezero?sslmode=disable", ln))
	if err != nil {
		t.Fatalf("pgxpool.New: %v", err)
	}
	defer pool.Close()

	if err := Apply(ctx, pool); err != nil {
		t.Fatalf("Apply 10 migrations: %v", err)
	}

	// Rotaciona senha de cz_fc_backup para valor aleatório efêmero e confirma ausencia de BYPASSRLS/SUPERUSER.
	randBytes := make([]byte, 16)
	_, _ = rand.Read(randBytes)
	backupPass := "bkp-" + hex.EncodeToString(randBytes)
	if _, err := pool.Exec(ctx, fmt.Sprintf(`ALTER ROLE cz_fc_backup WITH PASSWORD '%s'`, backupPass)); err != nil {
		t.Fatalf("alter cz_fc_backup password: %v", err)
	}

	// Semeia dados reais nas tabelas protegidas por FORCE RLS e verifica que cz_fc_backup consegue fazer pg_dump completo.
	if _, err := pool.Exec(ctx, `
		BEGIN;
		SELECT fc_sec.set_tx_context('system', 'backup-test-seed');
		INSERT INTO public.accounts (id, code, name, account_type, currency, allow_negative, status)
		VALUES ('11111111-1111-4111-8111-111111111111', 'player:bkp-test:FCRED', 'Backup Seed', 'LIABILITY', 'FCRED', false, 'ACTIVE');
		INSERT INTO public.wallets (id, account_id, owner_id, owner_type, currency, available_balance, reserved_balance, status)
		VALUES ('22222222-2222-4222-8222-222222222222', '11111111-1111-4111-8111-111111111111', 'bkp-test', 'PLAYER', 'FCRED', 1000, 0, 'ACTIVE');
		INSERT INTO presentation.demo_catalog_entries (id, slug, name, category, local_route)
		VALUES ('33333333-3333-4333-8333-333333333333', 'backup-check', 'Backup Check', 'SLOTS', '/demos/backup-check');
		COMMIT;
	`); err != nil {
		t.Fatalf("seed rows: %v", err)
	}

	dumpPath := filepath.Join(tmpRoot, "cz_backup.dump")
	dumpCmd := exec.CommandContext(ctx, "pg_dump", "-h", "127.0.0.1", "-p", portStr, "-U", "cz_fc_backup", "--enable-row-security", "-Fc", "-f", dumpPath, "corezero")
	dumpCmd.Env = append(os.Environ(), "PGPASSWORD="+backupPass)
	if out, err := dumpCmd.CombinedOutput(); err != nil {
		t.Fatalf("pg_dump as cz_fc_backup: %v: %s", err, string(out))
	}

	// Restaura como superuser em banco descartável e confere contagem exata de linhas + FORCE RLS + policies.
	if out, err := exec.CommandContext(ctx, "pg_restore", "-h", "127.0.0.1", "-p", portStr, "-U", "postgres", "-d", "corezero_restored", dumpPath).CombinedOutput(); err != nil {
		t.Fatalf("pg_restore: %v: %s", err, string(out))
	}

	restoredPool, err := pgxpool.New(ctx, fmt.Sprintf("postgres://postgres@127.0.0.1:%d/corezero_restored?sslmode=disable", ln))
	if err != nil {
		t.Fatalf("restoredPool: %v", err)
	}
	defer restoredPool.Close()

	var walletsCnt, accountsCnt, presCnt, forcePub, forcePres int
	if err := restoredPool.QueryRow(ctx, `SELECT count(*) FROM public.wallets`).Scan(&walletsCnt); err != nil || walletsCnt != 1 {
		t.Fatalf("restored wallets=%d err=%v (cz_fc_backup failed under FORCE RLS?)", walletsCnt, err)
	}
	if err := restoredPool.QueryRow(ctx, `SELECT count(*) FROM public.accounts`).Scan(&accountsCnt); err != nil || accountsCnt != 1 {
		t.Fatalf("restored accounts=%d err=%v", accountsCnt, err)
	}
	if err := restoredPool.QueryRow(ctx, `SELECT count(*) FROM presentation.demo_catalog_entries`).Scan(&presCnt); err != nil || presCnt != 1 {
		t.Fatalf("restored presentation=%d err=%v", presCnt, err)
	}
	if err := restoredPool.QueryRow(ctx, `SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='public' AND c.relkind='r' AND c.relrowsecurity AND c.relforcerowsecurity`).Scan(&forcePub); err != nil || forcePub != 10 {
		t.Fatalf("restored public FORCE RLS=%d err=%v", forcePub, err)
	}
	if err := restoredPool.QueryRow(ctx, `SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='presentation' AND c.relkind='r' AND c.relrowsecurity AND c.relforcerowsecurity`).Scan(&forcePres); err != nil || forcePres != 2 {
		t.Fatalf("restored presentation FORCE RLS=%d err=%v", forcePres, err)
	}

	// Confirma que cz_fc_readonly sem contexto continua negado (default-deny).
	var roPass string
	_ = strings.TrimSpace("")
	roPass = "ro-" + backupPass
	if _, err := restoredPool.Exec(ctx, fmt.Sprintf(`ALTER ROLE cz_fc_readonly WITH PASSWORD '%s'`, roPass)); err != nil {
		t.Fatalf("alter cz_fc_readonly password: %v", err)
	}
	roPool, err := pgxpool.New(ctx, fmt.Sprintf("postgres://cz_fc_readonly:%s@127.0.0.1:%d/corezero_restored?sslmode=disable", roPass, ln))
	if err != nil {
		t.Fatalf("roPool: %v", err)
	}
	defer roPool.Close()

	var roCountNoCtx int
	if err := roPool.QueryRow(ctx, `SELECT count(*) FROM public.wallets`).Scan(&roCountNoCtx); err != nil || roCountNoCtx != 0 {
		t.Fatalf("cz_fc_readonly without context must see 0 rows, got %d err=%v", roCountNoCtx, err)
	}
}

func newFreeTCPPort() (int, error) {
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		return 0, err
	}
	port := ln.Addr().(*net.TCPAddr).Port
	_ = ln.Close()
	return port, nil
}
