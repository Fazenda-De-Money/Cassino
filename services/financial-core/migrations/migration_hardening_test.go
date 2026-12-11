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

	"github.com/core-zero/financial-core/internal/db"
	"github.com/jackc/pgx/v5/pgxpool"
)

func randomTestSecret(t *testing.T) string {
	t.Helper()
	b := make([]byte, 16)
	if _, err := rand.Read(b); err != nil {
		t.Fatalf("rand.Read: %v", err)
	}
	return "rot-" + hex.EncodeToString(b)
}

func startDisposablePG17(t *testing.T, dbNames ...string) (int, string, *pgxpool.Pool) {
	t.Helper()
	for _, bin := range []string{"initdb", "pg_ctl", "createdb"} {
		if _, err := exec.LookPath(bin); err != nil {
			t.Skipf("%s not found in PATH", bin)
		}
	}
	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	t.Cleanup(cancel)

	tmpRoot, err := os.MkdirTemp("/tmp", "cz-mig-h-*")
	if err != nil {
		t.Fatalf("MkdirTemp: %v", err)
	}
	t.Cleanup(func() { _ = os.RemoveAll(tmpRoot) })

	pgData := filepath.Join(tmpRoot, "pgdata")
	pgSock := filepath.Join(tmpRoot, "sock")
	if err := os.MkdirAll(pgSock, 0o700); err != nil {
		t.Fatalf("mkdir sock: %v", err)
	}
	b := make([]byte, 16)
	if _, err := rand.Read(b); err != nil {
		t.Fatalf("rand.Read pwfile: %v", err)
	}
	adminPass := "pgadm-" + hex.EncodeToString(b)
	pwFile := filepath.Join(tmpRoot, "pgpw")
	if err := os.WriteFile(pwFile, []byte(adminPass), 0o600); err != nil {
		t.Fatalf("write pwfile: %v", err)
	}
	if out, err := exec.CommandContext(ctx, "initdb", "-D", pgData, "-U", "postgres", "--auth=scram-sha-256", "--pwfile="+pwFile, "--encoding=UTF8", "--locale=C.UTF-8").CombinedOutput(); err != nil {
		t.Fatalf("initdb: %v: %s", err, string(out))
	}

	port, err := newFreeTCPPort()
	if err != nil {
		t.Fatalf("newFreeTCPPort: %v", err)
	}
	conf := fmt.Sprintf("port = %d\nunix_socket_directories = '%s'\nlisten_addresses = '127.0.0.1'\npassword_encryption = 'scram-sha-256'\n", port, pgSock)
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

	for _, dbName := range dbNames {
		cCmd := exec.CommandContext(ctx, "createdb", "-h", "127.0.0.1", "-p", strconv.Itoa(port), "-U", "postgres", dbName)
		cCmd.Env = append(os.Environ(), "PGPASSWORD="+adminPass)
		if out, err := cCmd.CombinedOutput(); err != nil {
			t.Fatalf("createdb %s: %v: %s", dbName, err, string(out))
		}
	}

	pool, err := pgxpool.New(ctx, fmt.Sprintf("postgres://postgres:%s@127.0.0.1:%d/%s?sslmode=disable", adminPass, port, dbNames[0]))
	if err != nil {
		t.Fatalf("pgxpool.New: %v", err)
	}
	t.Cleanup(pool.Close)
	return port, adminPass, pool
}

func TestMigrationLifecycleUpgradeRollbackAndPasswordRotation(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 60*time.Second)
	t.Cleanup(cancel)

	port, adminPass, cleanPool := startDisposablePG17(t, "clean_db", "upgrade_db")

	// 1. Instalação limpa 000001..000010 + repetição idempotente + checksums.
	if err := Apply(ctx, cleanPool); err != nil {
		t.Fatalf("Apply clean: %v", err)
	}
	if err := Apply(ctx, cleanPool); err != nil {
		t.Fatalf("Apply repeated: %v", err)
	}
	pending, err := PlanPending(ctx, cleanPool)
	if err != nil || len(pending) != 0 {
		t.Fatalf("expected 0 pending after clean Apply, got %v err=%v", pending, err)
	}
	reports, err := VerifyChecksums(ctx, cleanPool)
	if err != nil || len(reports) != 10 {
		t.Fatalf("VerifyChecksums clean failed: count=%d err=%v", len(reports), err)
	}

	// 2. Atualização incremental de banco 000001..000009 -> 000010 e rollback 000010.
	upgPool, err := pgxpool.New(ctx, fmt.Sprintf("postgres://postgres:%s@127.0.0.1:%d/upgrade_db?sslmode=disable", adminPass, port))
	if err != nil {
		t.Fatalf("upgrade pool: %v", err)
	}
	t.Cleanup(upgPool.Close)

	migs, err := loadEmbeddedUpMigrations()
	if err != nil {
		t.Fatalf("loadEmbeddedUpMigrations: %v", err)
	}
	conn, err := upgPool.Acquire(ctx)
	if err != nil {
		t.Fatalf("Acquire upgrade: %v", err)
	}
	if err := ensureSchemaMigrations(ctx, conn); err != nil {
		t.Fatalf("ensureSchemaMigrations: %v", err)
	}
	conn.Release()

	for _, mig := range migs[:len(migs)-1] {
		if _, err := upgPool.Exec(ctx, mig.SQL); err != nil {
			t.Fatalf("exec pre-upgrade %s: %v", mig.Name, err)
		}
		if _, err := upgPool.Exec(ctx, `INSERT INTO schema_migrations (version, checksum_sha256, applied_by) VALUES ($1, $2, 'postgres')`, mig.Name, mig.Checksum); err != nil {
			t.Fatalf("insert schema_migrations %s: %v", mig.Name, err)
		}
	}
	if pendingBefore, err := PlanPending(ctx, upgPool); err != nil || len(pendingBefore) != 1 || !strings.HasPrefix(pendingBefore[0], "000010_") {
		t.Fatalf("expected only 000010 pending before upgrade, got %v err=%v", pendingBefore, err)
	}
	if err := Apply(ctx, upgPool); err != nil {
		t.Fatalf("Apply upgrade to 000010: %v", err)
	}
	if _, err := VerifyChecksums(ctx, upgPool); err != nil {
		t.Fatalf("VerifyChecksums after upgrade: %v", err)
	}

	// Rollback 000010.down.sql e reaplicação verificando idempotência.
	down10, err := files.ReadFile("000010_backup_readonly_rls_policies.down.sql")
	if err != nil {
		t.Fatalf("ReadFile 000010 down: %v", err)
	}
	if _, err := upgPool.Exec(ctx, string(down10)); err != nil {
		t.Fatalf("exec 000010 down: %v", err)
	}
	if _, err := upgPool.Exec(ctx, `DELETE FROM schema_migrations WHERE version = '000010_backup_readonly_rls_policies.up.sql'`); err != nil {
		t.Fatalf("delete 000010 record: %v", err)
	}
	if err := Apply(ctx, upgPool); err != nil {
		t.Fatalf("re-Apply 000010: %v", err)
	}

	// 3. Rejeição de senha estática/curta, modo estrito fail-closed sem todas as 7 roles LOGIN (ex. CZ_FC_MONITOR_PASSWORD)
	// e confirmação de que cz_fc_owner é NOLOGIN.
	var ownerCanLogin bool
	if err := cleanPool.QueryRow(ctx, `SELECT rolcanlogin FROM pg_roles WHERE rolname = 'cz_fc_owner'`).Scan(&ownerCanLogin); err != nil {
		t.Fatalf("check cz_fc_owner rolcanlogin: %v", err)
	}
	if ownerCanLogin {
		t.Fatal("cz_fc_owner unexpectedly has LOGIN capability")
	}

	if _, err := RotateRolePasswordsFromEnv(ctx, cleanPool, func(k string) string {
		if k == "CZ_FC_RUNTIME_PASSWORD" {
			return "cz-fc-15a1-local-scram"
		}
		return ""
	}); err == nil {
		t.Fatal("expected static default password rejection in RotateRolePasswordsFromEnv")
	}

	secrets := map[string]string{
		"CZ_FC_RUNTIME_PASSWORD":    randomTestSecret(t),
		"CZ_FC_MIGRATOR_PASSWORD":   randomTestSecret(t),
		"CZ_FC_BACKUP_PASSWORD":     randomTestSecret(t),
		"CZ_FC_READONLY_PASSWORD":   randomTestSecret(t),
		"CZ_FC_AUDITOR_PASSWORD":    randomTestSecret(t),
		"CZ_FC_RECONCILER_PASSWORD": randomTestSecret(t),
		"CZ_FC_MONITOR_PASSWORD":    randomTestSecret(t),
	}
	if _, err := RotateRolePasswordsWithOptions(ctx, cleanPool, func(k string) string {
		if k == "CZ_FC_MONITOR_PASSWORD" {
			return ""
		}
		return secrets[k]
	}, RotateOptions{RequireAllLoginRoles: true}); err == nil || !strings.Contains(err.Error(), "CZ_FC_MONITOR_PASSWORD") {
		t.Fatalf("expected fail-closed missing CZ_FC_MONITOR_PASSWORD error, got %v", err)
	}

	rotated, err := RotateRolePasswordsWithOptions(ctx, cleanPool, func(k string) string { return secrets[k] }, RotateOptions{RequireAllLoginRoles: true})
	if err != nil || len(rotated) != 7 {
		t.Fatalf("RotateRolePasswordsWithOptions: rotated=%v err=%v", rotated, err)
	}

	// Senha antiga estática deve falhar autenticação SCRAM no PostgreSQL após rotação em TODAS as 7 roles LOGIN.
	allLoginRoles := []string{
		"cz_fc_runtime",
		"cz_fc_migrator",
		"cz_fc_backup",
		"cz_fc_readonly",
		"cz_fc_auditor",
		"cz_fc_reconciler",
		"cz_fc_monitor",
	}
	for _, role := range allLoginRoles {
		for _, oldPass := range []string{"cz-fc-06a-local-scram", "cz-fc-15a1-local-scram"} {
			stalePool, pErr := pgxpool.New(ctx, fmt.Sprintf("postgres://%s:%s@127.0.0.1:%d/clean_db?sslmode=disable", role, oldPass, port))
			if pErr == nil {
				pingErr := stalePool.Ping(ctx)
				stalePool.Close()
				if pingErr == nil {
					t.Fatalf("old static password %q still authenticated %s after rotation!", oldPass, role)
				}
			}
		}
	}

	// Nova senha rotacionada autentica com sucesso e passa BuildPoolConfig endurecido.
	cfg, err := db.BuildPoolConfig(
		fmt.Sprintf("postgres://cz_fc_runtime:%s@127.0.0.1:%d/clean_db?sslmode=disable", secrets["CZ_FC_RUNTIME_PASSWORD"], port),
		db.PoolOptions{ForbidPostgresRole: true},
	)
	if err != nil {
		t.Fatalf("BuildPoolConfig rotated runtime: %v", err)
	}
	rtPool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		t.Fatalf("NewWithConfig rotated runtime: %v", err)
	}
	defer rtPool.Close()
	if err := rtPool.Ping(ctx); err != nil {
		t.Fatalf("rotated cz_fc_runtime failed to authenticate: %v", err)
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
