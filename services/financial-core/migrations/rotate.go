package migrations

import (
	"context"
	"fmt"
	"sort"
	"strings"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

const minRotatedRolePasswordLen = 24

var managedRoleEnvMap = map[string]string{
	"CZ_FC_RUNTIME_PASSWORD":    "cz_fc_runtime",
	"CZ_FC_MIGRATOR_PASSWORD":   "cz_fc_migrator",
	"CZ_FC_BACKUP_PASSWORD":     "cz_fc_backup",
	"CZ_FC_READONLY_PASSWORD":   "cz_fc_readonly",
	"CZ_FC_AUDITOR_PASSWORD":    "cz_fc_auditor",
	"CZ_FC_RECONCILER_PASSWORD": "cz_fc_reconciler",
	// cz_fc_monitor (LOGIN + pg_monitor) também nasce com a senha estática da migration 000008.
	"CZ_FC_MONITOR_PASSWORD": "cz_fc_monitor",
}

// IsStaticDefaultPassword identifica senhas estáticas legadas das migrations 000004/000008.
func IsStaticDefaultPassword(password string) bool {
	return strings.HasPrefix(password, "cz-fc-") && strings.HasSuffix(password, "-local-scram")
}

func validateManagedPassword(envName, password string) error {
	if len(password) < minRotatedRolePasswordLen {
		return fmt.Errorf("%s deve ter pelo menos %d caracteres", envName, minRotatedRolePasswordLen)
	}
	if IsStaticDefaultPassword(password) {
		return fmt.Errorf("%s não pode utilizar senha padrão estática de migration", envName)
	}
	for i := 0; i < len(password); i++ {
		if password[i] < 0x21 || password[i] == 0x7f {
			return fmt.Errorf("%s contém caractere inválido ou espaço em branco", envName)
		}
	}
	return nil
}

// RotateRolePasswordsFromEnv rotaciona via ALTER ROLE as senhas das roles gerenciadas fornecidas por ambiente.
// Nunca retorna nem registra os valores das senhas nos logs ou erros.
func RotateRolePasswordsFromEnv(ctx context.Context, pool *pgxpool.Pool, getenv func(string) string) ([]string, error) {
	if pool == nil {
		return nil, fmt.Errorf("pool PostgreSQL nulo para rotação")
	}

	envKeys := make([]string, 0, len(managedRoleEnvMap))
	for k := range managedRoleEnvMap {
		envKeys = append(envKeys, k)
	}
	sort.Strings(envKeys)

	type roleUpdate struct {
		roleName string
		password string
	}
	var updates []roleUpdate
	for _, envKey := range envKeys {
		raw := strings.TrimSpace(getenv(envKey))
		if raw == "" {
			continue
		}
		if err := validateManagedPassword(envKey, raw); err != nil {
			return nil, err
		}
		updates = append(updates, roleUpdate{
			roleName: managedRoleEnvMap[envKey],
			password: raw,
		})
	}
	if len(updates) == 0 {
		return nil, fmt.Errorf("nenhuma variável CZ_FC_*_PASSWORD definida para rotação")
	}

	tx, err := pool.Begin(ctx)
	if err != nil {
		return nil, fmt.Errorf("iniciar transação de rotação: %w", err)
	}
	defer func() { _ = tx.Rollback(ctx) }()

	rotated := make([]string, 0, len(updates))
	for _, upd := range updates {
		var exists bool
		if err := tx.QueryRow(ctx, `SELECT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = $1)`, upd.roleName).Scan(&exists); err != nil {
			return nil, fmt.Errorf("verificar role %s: %w", upd.roleName, err)
		}
		if !exists {
			return nil, fmt.Errorf("role gerenciada ausente no banco: %s", upd.roleName)
		}
		quotedRole := pgx.Identifier{upd.roleName}.Sanitize()
		escapedLit := "'" + strings.ReplaceAll(upd.password, "'", "''") + "'"
		// PostgreSQL ALTER ROLE não aceita bind parameter ($1) na cláusula PASSWORD.
		if _, err := tx.Exec(ctx, fmt.Sprintf("ALTER ROLE %s WITH PASSWORD %s", quotedRole, escapedLit)); err != nil {
			return nil, fmt.Errorf("rotacionar senha da role %s", upd.roleName)
		}
		rotated = append(rotated, upd.roleName)
	}

	if err := tx.Commit(ctx); err != nil {
		return nil, fmt.Errorf("confirmar rotação de senhas: %w", err)
	}
	return rotated, nil
}
