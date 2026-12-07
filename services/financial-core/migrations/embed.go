package migrations

import (
	"context"
	"crypto/sha256"
	"embed"
	"encoding/hex"
	"errors"
	"fmt"
	"io/fs"
	"sort"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

//go:embed *.sql
var files embed.FS

const migrationLockID int64 = 9001001001

// MigrationChecksumReport descreve o estado de integridade de uma migration embutida frente ao banco.
type MigrationChecksumReport struct {
	Version          string `json:"version"`
	ExpectedChecksum string `json:"expected_checksum"`
	ActualChecksum   string `json:"actual_checksum,omitempty"`
	Applied          bool   `json:"applied"`
	Match            bool   `json:"match"`
	Status           string `json:"status"`
}

type embeddedMigration struct {
	Name     string
	SQL      string
	Checksum string
}

func loadEmbeddedUpMigrations() ([]embeddedMigration, error) {
	entries, err := fs.ReadDir(files, ".")
	if err != nil {
		return nil, fmt.Errorf("read embedded migrations: %w", err)
	}

	var names []string
	for _, e := range entries {
		if !e.IsDir() && strings.HasSuffix(e.Name(), ".up.sql") {
			names = append(names, e.Name())
		}
	}
	sort.Strings(names)

	migs := make([]embeddedMigration, 0, len(names))
	for _, name := range names {
		raw, err := files.ReadFile(name)
		if err != nil {
			return nil, fmt.Errorf("read migration %s: %w", name, err)
		}
		migs = append(migs, embeddedMigration{
			Name:     name,
			SQL:      string(raw),
			Checksum: sha256Hex(raw),
		})
	}
	return migs, nil
}

func sha256Hex(data []byte) string {
	sum := sha256.Sum256(data)
	return hex.EncodeToString(sum[:])
}

func ensureSchemaMigrations(ctx context.Context, conn *pgxpool.Conn) error {
	stmts := []string{
		`CREATE TABLE IF NOT EXISTS schema_migrations (
			version TEXT PRIMARY KEY,
			applied_at TIMESTAMPTZ NOT NULL DEFAULT now()
		)`,
		`ALTER TABLE schema_migrations ADD COLUMN IF NOT EXISTS checksum_sha256 TEXT NOT NULL DEFAULT ''`,
		`ALTER TABLE schema_migrations ADD COLUMN IF NOT EXISTS execution_ms BIGINT NOT NULL DEFAULT 0`,
		`ALTER TABLE schema_migrations ADD COLUMN IF NOT EXISTS applied_by TEXT NOT NULL DEFAULT ''`,
	}
	for _, stmt := range stmts {
		if _, err := conn.Exec(ctx, stmt); err != nil {
			return fmt.Errorf("ensure schema_migrations: %w", err)
		}
	}
	return nil
}

// Apply executa todas as migrations *.up.sql pendentes de forma idempotente e segura sob advisory lock.
func Apply(ctx context.Context, pool *pgxpool.Pool) error {
	conn, err := pool.Acquire(ctx)
	if err != nil {
		return fmt.Errorf("acquire migration connection: %w", err)
	}
	defer conn.Release()

	// Advisory lock evita corrida quando múltiplas instâncias sobem ao mesmo tempo.
	if _, err := conn.Exec(ctx, "SELECT pg_advisory_lock($1)", migrationLockID); err != nil {
		return fmt.Errorf("acquire migration advisory lock: %w", err)
	}
	defer func() {
		_, _ = conn.Exec(context.Background(), "SELECT pg_advisory_unlock($1)", migrationLockID)
	}()

	if err := ensureSchemaMigrations(ctx, conn); err != nil {
		return err
	}

	migs, err := loadEmbeddedUpMigrations()
	if err != nil {
		return err
	}

	var currentRole string
	if err := conn.QueryRow(ctx, "SELECT current_user").Scan(&currentRole); err != nil {
		return fmt.Errorf("inspect current_user for migrations: %w", err)
	}

	for _, mig := range migs {
		var existingChecksum string
		err := conn.QueryRow(ctx, "SELECT checksum_sha256 FROM schema_migrations WHERE version = $1", mig.Name).Scan(&existingChecksum)
		if err == nil {
			if existingChecksum == "" {
				if _, uErr := conn.Exec(
					ctx,
					"UPDATE schema_migrations SET checksum_sha256 = $2 WHERE version = $1 AND checksum_sha256 = ''",
					mig.Name, mig.Checksum,
				); uErr != nil {
					return fmt.Errorf("backfill checksum for %s: %w", mig.Name, uErr)
				}
			}
			continue
		}
		if !errors.Is(err, pgx.ErrNoRows) {
			return fmt.Errorf("check migration %s: %w", mig.Name, err)
		}

		tx, err := conn.Begin(ctx)
		if err != nil {
			return fmt.Errorf("begin migration %s: %w", mig.Name, err)
		}
		startedAt := time.Now()
		if _, err := tx.Exec(ctx, mig.SQL); err != nil {
			_ = tx.Rollback(ctx)
			return fmt.Errorf("execute migration %s: %w", mig.Name, err)
		}
		elapsedMS := time.Since(startedAt).Milliseconds()
		if _, err := tx.Exec(
			ctx,
			`INSERT INTO schema_migrations (version, checksum_sha256, execution_ms, applied_by)
			 VALUES ($1, $2, $3, $4)`,
			mig.Name, mig.Checksum, elapsedMS, currentRole,
		); err != nil {
			_ = tx.Rollback(ctx)
			return fmt.Errorf("record migration %s: %w", mig.Name, err)
		}
		if err := tx.Commit(ctx); err != nil {
			return fmt.Errorf("commit migration %s: %w", mig.Name, err)
		}
	}

	return nil
}

// PlanPending retorna em modo dry-run somente leitura as migrations *.up.sql ainda não aplicadas.
func PlanPending(ctx context.Context, pool *pgxpool.Pool) ([]string, error) {
	migs, err := loadEmbeddedUpMigrations()
	if err != nil {
		return nil, err
	}

	var tableExists bool
	if err := pool.QueryRow(ctx, "SELECT to_regclass('schema_migrations') IS NOT NULL").Scan(&tableExists); err != nil {
		return nil, fmt.Errorf("check schema_migrations existence: %w", err)
	}

	applied := make(map[string]struct{}, len(migs))
	if tableExists {
		rows, err := pool.Query(ctx, "SELECT version FROM schema_migrations")
		if err != nil {
			return nil, fmt.Errorf("query applied migrations: %w", err)
		}
		defer rows.Close()

		for rows.Next() {
			var version string
			if err := rows.Scan(&version); err != nil {
				return nil, fmt.Errorf("scan applied migration: %w", err)
			}
			applied[version] = struct{}{}
		}
		if err := rows.Err(); err != nil {
			return nil, fmt.Errorf("iterate applied migrations: %w", err)
		}
	}

	var pending []string
	for _, mig := range migs {
		if _, ok := applied[mig.Name]; !ok {
			pending = append(pending, mig.Name)
		}
	}
	return pending, nil
}

// VerifyChecksums compara o SHA-256 de cada arquivo *.up.sql embutido com schema_migrations.
// Retorna erro caso exista qualquer drift (checksum registrado divergente do embutido).
func VerifyChecksums(ctx context.Context, pool *pgxpool.Pool) ([]MigrationChecksumReport, error) {
	migs, err := loadEmbeddedUpMigrations()
	if err != nil {
		return nil, err
	}

	var tableExists bool
	if err := pool.QueryRow(ctx, "SELECT to_regclass('schema_migrations') IS NOT NULL").Scan(&tableExists); err != nil {
		return nil, fmt.Errorf("check schema_migrations existence: %w", err)
	}

	recorded := make(map[string]string, len(migs))
	if tableExists {
		var hasChecksumCol bool
		if err := pool.QueryRow(ctx, `
			SELECT EXISTS (
				SELECT 1 FROM information_schema.columns
				WHERE table_schema = ANY(current_schemas(false))
				  AND table_name = 'schema_migrations'
				  AND column_name = 'checksum_sha256'
			)`).Scan(&hasChecksumCol); err != nil {
			return nil, fmt.Errorf("inspect schema_migrations columns: %w", err)
		}

		query := "SELECT version, ''::text FROM schema_migrations"
		if hasChecksumCol {
			query = "SELECT version, checksum_sha256 FROM schema_migrations"
		}
		rows, err := pool.Query(ctx, query)
		if err != nil {
			return nil, fmt.Errorf("query migration checksums: %w", err)
		}
		defer rows.Close()

		for rows.Next() {
			var version, checksum string
			if err := rows.Scan(&version, &checksum); err != nil {
				return nil, fmt.Errorf("scan migration checksum: %w", err)
			}
			recorded[version] = checksum
		}
		if err := rows.Err(); err != nil {
			return nil, fmt.Errorf("iterate migration checksums: %w", err)
		}
	}

	reports := make([]MigrationChecksumReport, 0, len(migs))
	var drifted []string
	for _, mig := range migs {
		actual, ok := recorded[mig.Name]
		rep := MigrationChecksumReport{
			Version:          mig.Name,
			ExpectedChecksum: mig.Checksum,
			ActualChecksum:   actual,
			Applied:          ok,
		}
		switch {
		case !ok:
			rep.Status = "pending"
		case actual == "":
			rep.Status = "missing_checksum"
		case actual == mig.Checksum:
			rep.Match = true
			rep.Status = "ok"
		default:
			rep.Status = "drift"
			drifted = append(drifted, mig.Name)
		}
		reports = append(reports, rep)
	}

	if len(drifted) > 0 {
		return reports, fmt.Errorf("migration checksum drift detected: %s", strings.Join(drifted, ", "))
	}
	return reports, nil
}

// RollbackVersion executa a migration .down.sql correspondente e remove a entrada de schema_migrations.
func RollbackVersion(ctx context.Context, pool *pgxpool.Pool, upVersion string) error {
	if !strings.HasSuffix(upVersion, ".up.sql") {
		return fmt.Errorf("invalid up migration version %q", upVersion)
	}
	downName := strings.TrimSuffix(upVersion, ".up.sql") + ".down.sql"
	sqlBytes, err := files.ReadFile(downName)
	if err != nil {
		return fmt.Errorf("read down migration %s: %w", downName, err)
	}

	conn, err := pool.Acquire(ctx)
	if err != nil {
		return fmt.Errorf("acquire rollback connection: %w", err)
	}
	defer conn.Release()

	if _, err := conn.Exec(ctx, "SELECT pg_advisory_lock($1)", migrationLockID); err != nil {
		return fmt.Errorf("acquire rollback advisory lock: %w", err)
	}
	defer func() {
		_, _ = conn.Exec(context.Background(), "SELECT pg_advisory_unlock($1)", migrationLockID)
	}()

	var applied bool
	if err := conn.QueryRow(ctx, "SELECT EXISTS(SELECT 1 FROM schema_migrations WHERE version = $1)", upVersion).Scan(&applied); err != nil {
		return fmt.Errorf("check version %s: %w", upVersion, err)
	}
	if !applied {
		return nil
	}

	tx, err := conn.Begin(ctx)
	if err != nil {
		return fmt.Errorf("begin rollback %s: %w", downName, err)
	}
	if _, err := tx.Exec(ctx, string(sqlBytes)); err != nil {
		_ = tx.Rollback(ctx)
		return fmt.Errorf("execute rollback %s: %w", downName, err)
	}
	if _, err := tx.Exec(ctx, "DELETE FROM schema_migrations WHERE version = $1", upVersion); err != nil {
		_ = tx.Rollback(ctx)
		return fmt.Errorf("delete migration record %s: %w", upVersion, err)
	}
	return tx.Commit(ctx)
}
