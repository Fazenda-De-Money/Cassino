package main

import (
	"context"
	"encoding/json"
	"flag"
	"fmt"
	"os"
	"os/signal"
	"strings"
	"syscall"
	"time"

	"github.com/core-zero/financial-core/internal/db"
	"github.com/core-zero/financial-core/migrations"
	"github.com/jackc/pgx/v5/pgxpool"
)

func main() {
	action := flag.String("action", "status", "acao de migration: apply | check | dry-run | status | rotate-passwords")
	allowAdmin := flag.Bool("allow-admin-role", false, "permite role administrativa (CORE_ZERO_FORBID_POSTGRES_ROLE=false)")
	allowPartialRotation := flag.Bool("allow-partial", false, "permite rotacionar apenas um subconjunto de roles LOGIN (default exige todas)")
	flag.Parse()

	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	os.Exit(runCLIWithOptions(ctx, strings.TrimSpace(*action), *allowAdmin, *allowPartialRotation))
}

func runCLI(ctx context.Context, action string, allowAdmin bool) int {
	return runCLIWithOptions(ctx, action, allowAdmin, false)
}

func runCLIWithOptions(ctx context.Context, action string, allowAdmin bool, allowPartialRotation bool) int {
	switch action {
	case "apply", "check", "dry-run", "status", "rotate-passwords":
	default:
		fmt.Fprintf(os.Stderr, "acao invalida %q: use apply | check | dry-run | status | rotate-passwords\n", action)
		return 2
	}

	dsn := strings.TrimSpace(os.Getenv("MIGRATION_DATABASE_URL"))
	usingMigURL := dsn != ""
	if !usingMigURL {
		dsn = strings.TrimSpace(os.Getenv("DATABASE_URL"))
	}
	if dsn == "" {
		fmt.Fprintln(os.Stderr, "MIGRATION_DATABASE_URL ou DATABASE_URL deve estar definida")
		return 2
	}

	opts := db.PoolOptionsFromEnv()
	if opts.MaxConns > 4 || opts.MaxConns <= 0 {
		opts.MaxConns = 4
	}
	opts.MinConns = 0
	if usingMigURL || allowAdmin {
		opts.ForbidPostgresRole = false
	}

	connCtx, cancel := context.WithTimeout(ctx, 30*time.Second)
	defer cancel()
	pool, err := db.NewPoolWithRetry(connCtx, dsn, opts)
	if err != nil {
		fmt.Fprintf(os.Stderr, "falha ao conectar PostgreSQL (%s): %v\n", db.SanitizeDSN(dsn), db.RedactError(err, dsn))
		return 1
	}
	defer pool.Close()

	if err := executeAction(ctx, pool, action, allowPartialRotation); err != nil {
		fmt.Fprintf(os.Stderr, "erro na acao %s: %v\n", action, db.RedactError(err, dsn))
		return 1
	}
	return 0
}

func executeAction(ctx context.Context, pool *pgxpool.Pool, action string, allowPartialRotation bool) error {
	enc := json.NewEncoder(os.Stdout)
	enc.SetIndent("", "  ")

	switch action {
	case "apply":
		if err := migrations.Apply(ctx, pool); err != nil {
			return err
		}
		reports, err := migrations.VerifyChecksums(ctx, pool)
		if err != nil {
			return err
		}
		return enc.Encode(map[string]any{"action": "apply", "applied": len(reports), "reports": reports})
	case "check":
		reports, err := migrations.VerifyChecksums(ctx, pool)
		_ = enc.Encode(map[string]any{"action": "check", "reports": reports})
		return err
	case "dry-run":
		pending, err := migrations.PlanPending(ctx, pool)
		if err != nil {
			return err
		}
		return enc.Encode(map[string]any{"action": "dry-run", "pending": pending, "count": len(pending)})
	case "rotate-passwords":
		rotated, err := migrations.RotateRolePasswordsWithOptions(ctx, pool, os.Getenv, migrations.RotateOptions{
			RequireAllLoginRoles: !allowPartialRotation,
		})
		if err != nil {
			return err
		}
		return enc.Encode(map[string]any{"action": "rotate-passwords", "rotated_roles": rotated})
	default: // status
		pending, err := migrations.PlanPending(ctx, pool)
		if err != nil {
			return err
		}
		reports, checkErr := migrations.VerifyChecksums(ctx, pool)
		_ = enc.Encode(map[string]any{"action": "status", "pending": pending, "reports": reports})
		return checkErr
	}
}
