package testutil

import (
	"context"
	"fmt"
	"os"
	"os/exec"
	"path/filepath"
	"regexp"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// HardenedEnv encapsula um PostgreSQL 17 isolado com pools separados por papel operacional.
type HardenedEnv struct {
	*Env
	MigratorPool   *pgxpool.Pool
	RuntimePool    *pgxpool.Pool
	AuditorPool    *pgxpool.Pool
	ReconcilerPool *pgxpool.Pool
}

// StartHardenedEnv inicializa ambiente efêmero e abre pools distintos para migration, runtime, auditoria e reconciliação.
func StartHardenedEnv(ctx context.Context, maxConns int32) (*HardenedEnv, error) {
	base, err := StartEnv(ctx, maxConns)
	if err != nil {
		return nil, err
	}
	he := &HardenedEnv{Env: base}
	he.MigratorPool, err = he.openRolePool(ctx, "cz_fc_migrator", "", 4)
	if err != nil {
		he.Close()
		return nil, err
	}
	he.RuntimePool, err = he.openRolePool(ctx, "cz_fc_runtime", "", maxConns)
	if err != nil {
		he.Close()
		return nil, err
	}
	he.AuditorPool, err = he.openRolePool(ctx, "cz_fc_auditor", "", 4)
	if err != nil {
		he.Close()
		return nil, err
	}
	he.ReconcilerPool, err = he.openRolePool(ctx, "cz_fc_reconciler", "", 4)
	if err != nil {
		he.Close()
		return nil, err
	}
	return he, nil
}

// OpenRolePool abre um pool adicional para a role PostgreSQL informada no mesmo ambiente endurecido.
func (he *HardenedEnv) OpenRolePool(ctx context.Context, role string, maxConns int32) (*pgxpool.Pool, error) {
	if he == nil || he.Env == nil {
		return nil, fmt.Errorf("hardened env is nil")
	}
	return he.openRolePool(ctx, role, "", maxConns)
}

func rolePasswordFromEnv(role string) string {
	if suffix, ok := strings.CutPrefix(strings.TrimSpace(role), "cz_fc_"); ok && suffix != "" {
		if pass := os.Getenv("CZ_PG_" + strings.ToUpper(suffix) + "_PASS"); pass != "" {
			return pass
		}
	}
	return os.Getenv("FC_06A_ROLE_PASS")
}

func (he *HardenedEnv) openRolePool(ctx context.Context, role, dbOverride string, maxConns int32) (*pgxpool.Pool, error) {
	if maxConns <= 0 {
		maxConns = 16
	}
	cfg, err := pgxpool.ParseConfig(he.PGDSN)
	if err != nil {
		return nil, err
	}
	cfg.ConnConfig.User = role
	if pass := rolePasswordFromEnv(role); pass != "" {
		cfg.ConnConfig.Password = pass
	}
	if dbOverride != "" {
		cfg.ConnConfig.Database = dbOverride
	}
	cfg.MaxConns = maxConns
	cfg.MinConns = min(4, maxConns)
	cfg.MaxConnLifetime = 15 * time.Minute
	p, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		return nil, fmt.Errorf("connect pool role %s: %w", role, err)
	}
	if err := p.Ping(ctx); err != nil {
		p.Close()
		return nil, fmt.Errorf("ping pool role %s: %w", role, err)
	}
	he.cleanupFuncs = append(he.cleanupFuncs, p.Close)
	return p, nil
}

var validRestoreDBName = regexp.MustCompile(`^[a-z0-9_]{1,48}$`)

// BackupAndRestore executa pg_dump -Fc e pg_restore em um banco isolado novo e retorna pool cz_fc_runtime.
func (he *HardenedEnv) BackupAndRestore(ctx context.Context, targetDB string) (*pgxpool.Pool, error) {
	if !validRestoreDBName.MatchString(targetDB) {
		return nil, fmt.Errorf("invalid target db name %q", targetDB)
	}
	cfg, err := pgxpool.ParseConfig(he.PGDSN)
	if err != nil {
		return nil, err
	}
	tmpDir, err := os.MkdirTemp("", "core-zero-restore-*")
	if err != nil {
		return nil, err
	}
	he.cleanupFuncs = append(he.cleanupFuncs, func() { _ = os.RemoveAll(tmpDir) })

	dumpPath := filepath.Join(tmpDir, "corezero.dump")
	host := cfg.ConnConfig.Host
	port := strconv.Itoa(int(cfg.ConnConfig.Port))
	srcDB := cfg.ConnConfig.Database
	safeDB := pgx.Identifier{targetDB}.Sanitize()

	if _, err := he.Pool.Exec(ctx, "DROP DATABASE IF EXISTS "+safeDB+" WITH (FORCE)"); err != nil {
		return nil, err
	}
	if _, err := he.Pool.Exec(ctx, "CREATE DATABASE "+safeDB+" ENCODING 'UTF8'"); err != nil {
		return nil, err
	}
	// #nosec G204 -- args são derivados de pgxpool config local (loopback/porta) e diretório temporário criado pelo próprio processo.
	if out, err := exec.CommandContext(ctx, "pg_dump", "-h", host, "-p", port, "-U", "postgres", "-Fc", "-f", dumpPath, srcDB).CombinedOutput(); err != nil {
		return nil, fmt.Errorf("pg_dump: %w: %s", err, string(out))
	}
	// #nosec G204 -- targetDB validado via validRestoreDBName e binário pg_restore local com args fixos.
	if out, err := exec.CommandContext(ctx, "pg_restore", "-h", host, "-p", port, "-U", "postgres", "-d", targetDB, dumpPath).CombinedOutput(); err != nil {
		return nil, fmt.Errorf("pg_restore: %w: %s", err, string(out))
	}
	return he.openRolePool(ctx, "cz_fc_runtime", targetDB, 8)
}
