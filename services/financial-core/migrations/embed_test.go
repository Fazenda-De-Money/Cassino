package migrations

import (
	"context"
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

func TestEmbeddedMigrationsDeterministicSHA256(t *testing.T) {
	first, err := loadEmbeddedUpMigrations()
	if err != nil {
		t.Fatalf("loadEmbeddedUpMigrations (1): %v", err)
	}
	second, err := loadEmbeddedUpMigrations()
	if err != nil {
		t.Fatalf("loadEmbeddedUpMigrations (2): %v", err)
	}
	if len(first) != 10 || len(first) != len(second) {
		t.Fatalf("expected 10 embedded up migrations, got %d / %d", len(first), len(second))
	}
	for i := range first {
		if first[i].Name != second[i].Name || first[i].Checksum != second[i].Checksum || len(first[i].Checksum) != 64 {
			t.Fatalf("invalid or non-deterministic migration metadata at %d: %+v vs %+v", i, first[i].Name, second[i].Name)
		}
		if i > 0 && first[i-1].Name >= first[i].Name {
			t.Fatalf("migrations not sorted: %s >= %s", first[i-1].Name, first[i].Name)
		}
	}
}

func TestPlanPendingApplyAndVerifyChecksums(t *testing.T) {
	if _, err := exec.LookPath("initdb"); err != nil {
		t.Skip("initdb not found in PATH")
	}

	ctx, cancel := context.WithTimeout(context.Background(), 45*time.Second)
	defer cancel()

	pool := startTempPGPool(t, ctx)

	pending, err := PlanPending(ctx, pool)
	if err != nil || len(pending) != 10 {
		t.Fatalf("PlanPending before Apply: len=%d err=%v", len(pending), err)
	}

	var exists bool
	if err := pool.QueryRow(ctx, "SELECT to_regclass('schema_migrations') IS NOT NULL").Scan(&exists); err != nil || exists {
		t.Fatalf("PlanPending must be read-only (exists=%v err=%v)", exists, err)
	}

	if err := Apply(ctx, pool); err != nil {
		t.Fatalf("Apply: %v", err)
	}
	if pendingAfter, err := PlanPending(ctx, pool); err != nil || len(pendingAfter) != 0 {
		t.Fatalf("PlanPending after Apply: %v err=%v", pendingAfter, err)
	}

	reports, err := VerifyChecksums(ctx, pool)
	if err != nil || len(reports) != 10 {
		t.Fatalf("VerifyChecksums: len=%d err=%v", len(reports), err)
	}
	for _, r := range reports {
		if !r.Applied || !r.Match || r.Status != "ok" {
			t.Fatalf("unexpected checksum report: %+v", r)
		}
	}

	// Validar objetos da 000008 (roles nativas + schema presentation com FORCE RLS e 8 policies)
	var roleCount, presForce, presPolicies int
	if err := pool.QueryRow(ctx, `SELECT count(*) FROM pg_roles WHERE rolname IN ('cz_fc_readonly','cz_fc_backup','cz_fc_monitor') AND NOT rolsuper AND NOT rolbypassrls AND NOT rolcreaterole AND NOT rolcreatedb`).Scan(&roleCount); err != nil || roleCount != 3 {
		t.Fatalf("expected 3 hardened native roles, got %d err=%v", roleCount, err)
	}
	if err := pool.QueryRow(ctx, `SELECT count(*) FROM pg_class c JOIN pg_namespace n ON n.oid=c.relnamespace WHERE n.nspname='presentation' AND c.relkind='r' AND c.relrowsecurity AND c.relforcerowsecurity`).Scan(&presForce); err != nil || presForce != 2 {
		t.Fatalf("expected 2 presentation tables with FORCE RLS, got %d err=%v", presForce, err)
	}
	if err := pool.QueryRow(ctx, `SELECT count(*) FROM pg_policies WHERE schemaname='presentation'`).Scan(&presPolicies); err != nil || presPolicies != 10 {
		t.Fatalf("expected 10 presentation policies (8 from 000008 + 2 backup policies from 000010), got %d err=%v", presPolicies, err)
	}

	// Backfill de checksum vazio + detecção de drift
	if _, err := pool.Exec(ctx, "UPDATE schema_migrations SET checksum_sha256 = '' WHERE version = $1", reports[0].Version); err != nil {
		t.Fatalf("clear checksum: %v", err)
	}
	if err := Apply(ctx, pool); err != nil {
		t.Fatalf("Apply backfill: %v", err)
	}
	if _, err := VerifyChecksums(ctx, pool); err != nil {
		t.Fatalf("VerifyChecksums after backfill: %v", err)
	}

	if _, err := pool.Exec(ctx, "UPDATE schema_migrations SET checksum_sha256 = $1 WHERE version = $2", strings.Repeat("0", 64), reports[0].Version); err != nil {
		t.Fatalf("inject drift: %v", err)
	}
	if driftReports, err := VerifyChecksums(ctx, pool); err == nil || driftReports[0].Status != "drift" {
		t.Fatalf("expected drift error and status, got err=%v rep=%+v", err, driftReports[0])
	}
}

func startTempPGPool(t *testing.T, ctx context.Context) *pgxpool.Pool {
	t.Helper()
	tmpDir, err := os.MkdirTemp("/tmp", "cz-mig-*")
	if err != nil {
		t.Fatalf("MkdirTemp: %v", err)
	}
	t.Cleanup(func() { _ = os.RemoveAll(tmpDir) })
	pgData, pgSock := filepath.Join(tmpDir, "pgdata"), filepath.Join(tmpDir, "sock")
	if out, err := exec.CommandContext(ctx, "mkdir", "-p", pgSock).CombinedOutput(); err != nil {
		t.Fatalf("mkdir sock: %v (%s)", err, string(out))
	}
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		t.Fatalf("listen: %v", err)
	}
	port := ln.Addr().(*net.TCPAddr).Port
	_ = ln.Close()

	if out, err := exec.CommandContext(ctx, "initdb", "-D", pgData, "-U", "postgres", "--auth=trust", "--encoding=UTF8", "--locale=C.UTF-8").CombinedOutput(); err != nil {
		t.Fatalf("initdb: %v: %s", err, string(out))
	}
	conf := fmt.Sprintf("port = %d\nunix_socket_directories = '%s'\nlisten_addresses = '127.0.0.1'\n", port, pgSock)
	if out, err := exec.CommandContext(ctx, "sh", "-c", fmt.Sprintf("printf %q >> %q", conf, filepath.Join(pgData, "postgresql.conf"))).CombinedOutput(); err != nil {
		t.Fatalf("conf: %v: %s", err, string(out))
	}
	if out, err := exec.CommandContext(ctx, "pg_ctl", "-D", pgData, "-l", filepath.Join(tmpDir, "pg.log"), "-w", "start").CombinedOutput(); err != nil {
		t.Fatalf("pg_ctl start: %v: %s", err, string(out))
	}
	t.Cleanup(func() { _ = exec.Command("pg_ctl", "-D", pgData, "-m", "immediate", "-w", "stop").Run() })

	if out, err := exec.CommandContext(ctx, "createdb", "-h", "127.0.0.1", "-p", strconv.Itoa(port), "-U", "postgres", "corezero").CombinedOutput(); err != nil {
		t.Fatalf("createdb: %v: %s", err, string(out))
	}
	pool, err := pgxpool.New(ctx, fmt.Sprintf("postgres://postgres@127.0.0.1:%d/corezero?sslmode=disable", port))
	if err != nil {
		t.Fatalf("pgxpool.New: %v", err)
	}
	t.Cleanup(pool.Close)
	return pool
}
