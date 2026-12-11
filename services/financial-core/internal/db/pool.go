package db

import (
	"context"
	"crypto/tls"
	"crypto/x509"
	"errors"
	"fmt"
	"math"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/jackc/pgx/v5"
	"github.com/jackc/pgx/v5/pgxpool"
)

// PoolOptions configura limites, TLS, timeouts e hardening do pool PostgreSQL.
type PoolOptions struct {
	MaxConns               int32
	MinConns               int32
	MaxConnLifetime        time.Duration
	MaxConnIdleTime        time.Duration
	HealthCheckPeriod      time.Duration
	ConnectTimeout         time.Duration
	StatementTimeoutMS     int
	LockTimeoutMS          int
	IdleInTxTimeoutMS      int
	QueryExecMode          string
	RequireTLS             bool
	SSLRootCert            string
	ForbidPostgresRole     bool
	StartupPingRetries     int
	StartupPingBaseBackoff time.Duration
	ApplicationName        string
}

// PoolOptionsFromEnv lê parâmetros de pool do ambiente preservando os padrões locais seguros.
func PoolOptionsFromEnv() PoolOptions {
	opts := PoolOptions{
		MaxConns:               envInt32Bounded("DB_MAX_CONNS", 64, 1, 512),
		MinConns:               envInt32Bounded("DB_MIN_CONNS", 4, 0, 512),
		MaxConnLifetime:        envDuration("DB_MAX_CONN_LIFETIME", 30*time.Minute),
		MaxConnIdleTime:        envDuration("DB_MAX_CONN_IDLE_TIME", 5*time.Minute),
		HealthCheckPeriod:      envDuration("DB_HEALTH_CHECK_PERIOD", 30*time.Second),
		ConnectTimeout:         envDuration("DB_CONNECT_TIMEOUT", 5*time.Second),
		StatementTimeoutMS:     envIntBounded("DB_STATEMENT_TIMEOUT_MS", 0, 0, 300000),
		LockTimeoutMS:          envIntBounded("DB_LOCK_TIMEOUT_MS", 0, 0, 300000),
		IdleInTxTimeoutMS:      envIntBounded("DB_IDLE_IN_TX_TIMEOUT_MS", 0, 0, 300000),
		QueryExecMode:          strings.TrimSpace(os.Getenv("DB_QUERY_EXEC_MODE")),
		RequireTLS:             os.Getenv("CORE_ZERO_REQUIRE_TLS") == "true",
		SSLRootCert:            strings.TrimSpace(os.Getenv("DB_SSL_ROOT_CERT")),
		ForbidPostgresRole:     os.Getenv("CORE_ZERO_FORBID_POSTGRES_ROLE") == "true",
		StartupPingRetries:     envIntBounded("DB_STARTUP_PING_RETRIES", 0, 0, 20),
		StartupPingBaseBackoff: time.Duration(envIntBounded("DB_STARTUP_PING_BACKOFF_MS", 500, 50, 30000)) * time.Millisecond,
		ApplicationName:        strings.TrimSpace(os.Getenv("DB_APPLICATION_NAME")),
	}
	if opts.MinConns > opts.MaxConns {
		opts.MinConns = opts.MaxConns
	}
	if opts.ApplicationName == "" {
		opts.ApplicationName = "core-zero-financial-core"
	}
	return opts
}

// BuildPoolConfig cria pgxpool.Config validando TLS estrito, role não privilegiada, timeouts e limites.
func BuildPoolConfig(dsn string, opts PoolOptions) (*pgxpool.Config, error) {
	if strings.TrimSpace(dsn) == "" {
		return nil, fmt.Errorf("empty database DSN")
	}
	if opts.RequireTLS {
		sslMode := extractSSLMode(dsn)
		if sslMode != "verify-full" && sslMode != "verify-ca" {
			return nil, fmt.Errorf("strict TLS required (sslmode=verify-full or verify-ca, got %q)", sslMode)
		}
	}

	cfg, err := pgxpool.ParseConfig(dsn)
	if err != nil {
		return nil, RedactError(fmt.Errorf("invalid database DSN: %w", err), dsn)
	}

	if opts.ForbidPostgresRole {
		if forbidden, base := isForbiddenRuntimeUsername(cfg.ConnConfig.User); forbidden {
			return nil, fmt.Errorf("managed admin role %q is forbidden for runtime application connections", base)
		}
	}
	if opts.ForbidPostgresRole || opts.RequireTLS {
		if strings.HasPrefix(cfg.ConnConfig.Password, "cz-fc-") && strings.HasSuffix(cfg.ConnConfig.Password, "-local-scram") {
			return nil, fmt.Errorf("static migration default password must be rotated before hardened runtime connections")
		}
	}

	if opts.MaxConns > 0 {
		cfg.MaxConns = opts.MaxConns
	}
	if opts.MinConns >= 0 {
		cfg.MinConns = opts.MinConns
	}
	if cfg.MinConns > cfg.MaxConns && cfg.MaxConns > 0 {
		cfg.MinConns = cfg.MaxConns
	}
	if opts.MaxConnLifetime > 0 {
		cfg.MaxConnLifetime = opts.MaxConnLifetime
	}
	if opts.MaxConnIdleTime > 0 {
		cfg.MaxConnIdleTime = opts.MaxConnIdleTime
	}
	if opts.HealthCheckPeriod > 0 {
		cfg.HealthCheckPeriod = opts.HealthCheckPeriod
	}
	if opts.ConnectTimeout > 0 {
		cfg.ConnConfig.ConnectTimeout = opts.ConnectTimeout
	}

	if opts.SSLRootCert != "" {
		if err := applyRootCAPEM(cfg, opts.SSLRootCert); err != nil {
			return nil, err
		}
	} else if cfg.ConnConfig.TLSConfig != nil && cfg.ConnConfig.TLSConfig.MinVersion < tls.VersionTLS12 {
		cfg.ConnConfig.TLSConfig.MinVersion = tls.VersionTLS12
	}

	if opts.QueryExecMode != "" {
		mode, modeErr := parseQueryExecMode(opts.QueryExecMode)
		if modeErr != nil {
			return nil, modeErr
		}
		cfg.ConnConfig.DefaultQueryExecMode = mode
	}

	if cfg.ConnConfig.RuntimeParams == nil {
		cfg.ConnConfig.RuntimeParams = make(map[string]string)
	}
	if opts.ApplicationName != "" {
		cfg.ConnConfig.RuntimeParams["application_name"] = opts.ApplicationName
	}
	if opts.StatementTimeoutMS > 0 {
		cfg.ConnConfig.RuntimeParams["statement_timeout"] = strconv.Itoa(opts.StatementTimeoutMS)
	}
	if opts.LockTimeoutMS > 0 {
		cfg.ConnConfig.RuntimeParams["lock_timeout"] = strconv.Itoa(opts.LockTimeoutMS)
	}
	if opts.IdleInTxTimeoutMS > 0 {
		cfg.ConnConfig.RuntimeParams["idle_in_transaction_session_timeout"] = strconv.Itoa(opts.IdleInTxTimeoutMS)
	}

	return cfg, nil
}

// NewPoolWithRetry abre o pool e valida conectividade com retry opcional (ex.: wakeup de instância Free).
func NewPoolWithRetry(ctx context.Context, dsn string, opts PoolOptions) (*pgxpool.Pool, error) {
	cfg, err := BuildPoolConfig(dsn, opts)
	if err != nil {
		return nil, err
	}
	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		return nil, RedactError(err, dsn)
	}

	var pingErr error
	for attempt := 0; attempt <= opts.StartupPingRetries; attempt++ {
		pingTimeout := opts.ConnectTimeout
		if pingTimeout <= 0 {
			pingTimeout = 5 * time.Second
		}
		pCtx, cancel := context.WithTimeout(ctx, pingTimeout)
		pingErr = pool.Ping(pCtx)
		cancel()
		if pingErr == nil {
			return pool, nil
		}
		if attempt == opts.StartupPingRetries {
			break
		}
		backoff := opts.StartupPingBaseBackoff << attempt
		if backoff > 8*time.Second || backoff <= 0 {
			backoff = 8 * time.Second
		}
		timer := time.NewTimer(backoff)
		select {
		case <-ctx.Done():
			timer.Stop()
			pool.Close()
			return nil, ctx.Err()
		case <-timer.C:
		}
	}

	pool.Close()
	return nil, RedactError(pingErr, dsn)
}

// SanitizeDSN remove usuário e senha de uma connection string para log seguro.
func SanitizeDSN(raw string) string {
	u, err := url.Parse(strings.TrimSpace(raw))
	if err == nil && u.Scheme != "" {
		if u.User != nil {
			u.User = url.User(u.User.Username())
		}
		return u.String()
	}
	parts := strings.Fields(raw)
	for i, part := range parts {
		if strings.HasPrefix(strings.ToLower(part), "password=") {
			parts[i] = "password=[REDACTED]"
		}
	}
	return strings.Join(parts, " ")
}

// RedactError substitui DSNs e senhas contidas em erros antes de registrá-los.
func RedactError(err error, dsns ...string) error {
	if err == nil {
		return nil
	}
	msg := err.Error()
	for _, raw := range dsns {
		if raw == "" {
			continue
		}
		msg = strings.ReplaceAll(msg, raw, SanitizeDSN(raw))
		if u, pErr := url.Parse(strings.TrimSpace(raw)); pErr == nil && u.User != nil {
			if pwd, ok := u.User.Password(); ok && pwd != "" {
				msg = strings.ReplaceAll(msg, pwd, "[REDACTED]")
				msg = strings.ReplaceAll(msg, url.QueryEscape(pwd), "[REDACTED]")
			}
		}
	}
	return errors.New(msg)
}

func applyRootCAPEM(cfg *pgxpool.Config, rawPath string) error {
	cleanPath := filepath.Clean(rawPath)
	pemBytes, err := os.ReadFile(cleanPath) // #nosec G304 -- caminho explícito de certificado CA em configuração local
	if err != nil {
		return fmt.Errorf("read DB_SSL_ROOT_CERT: %w", err)
	}
	caPool := x509.NewCertPool()
	if !caPool.AppendCertsFromPEM(pemBytes) {
		return fmt.Errorf("invalid PEM certificates in DB_SSL_ROOT_CERT")
	}
	if cfg.ConnConfig.TLSConfig == nil {
		cfg.ConnConfig.TLSConfig = &tls.Config{
			MinVersion: tls.VersionTLS12,
			ServerName: cfg.ConnConfig.Host,
		}
	}
	cfg.ConnConfig.TLSConfig.RootCAs = caPool
	if cfg.ConnConfig.TLSConfig.MinVersion < tls.VersionTLS12 {
		cfg.ConnConfig.TLSConfig.MinVersion = tls.VersionTLS12
	}
	return nil
}

func extractSSLMode(dsn string) string {
	trimmed := strings.TrimSpace(dsn)
	if u, err := url.Parse(trimmed); err == nil && u.Scheme != "" {
		return strings.ToLower(strings.TrimSpace(u.Query().Get("sslmode")))
	}
	for _, field := range strings.Fields(trimmed) {
		if k, v, ok := strings.Cut(field, "="); ok && strings.EqualFold(k, "sslmode") {
			return strings.ToLower(strings.Trim(v, "'\""))
		}
	}
	return ""
}

func isForbiddenRuntimeUsername(user string) (bool, string) {
	norm := strings.ToLower(strings.TrimSpace(user))
	base, _, _ := strings.Cut(norm, ".") // Compatível com formato Supavisor <role>.<project_ref>
	switch base {
	case "postgres", "supabase_admin", "service_role":
		return true, base
	default:
		return false, base
	}
}

func parseQueryExecMode(raw string) (pgx.QueryExecMode, error) {
	switch strings.ToLower(strings.TrimSpace(raw)) {
	case "cache_statement":
		return pgx.QueryExecModeCacheStatement, nil
	case "cache_describe":
		return pgx.QueryExecModeCacheDescribe, nil
	case "describe_exec":
		return pgx.QueryExecModeDescribeExec, nil
	case "exec":
		return pgx.QueryExecModeExec, nil
	case "simple_protocol":
		return pgx.QueryExecModeSimpleProtocol, nil
	default:
		return 0, fmt.Errorf("unsupported DB_QUERY_EXEC_MODE %q", raw)
	}
}

func envIntBounded(key string, def, minVal, maxVal int) int {
	raw := strings.TrimSpace(os.Getenv(key))
	if raw == "" {
		return def
	}
	v, err := strconv.Atoi(raw)
	if err != nil {
		return def
	}
	if v < minVal {
		return minVal
	}
	if v > maxVal {
		return maxVal
	}
	return v
}

func envInt32Bounded(key string, def, minVal, maxVal int32) int32 {
	v := envIntBounded(key, int(def), int(minVal), int(maxVal))
	if v < 0 || v > math.MaxInt32 {
		return def
	}
	return int32(v)
}

func envDuration(key string, def time.Duration) time.Duration {
	raw := strings.TrimSpace(os.Getenv(key))
	if raw == "" {
		return def
	}
	d, err := time.ParseDuration(raw)
	if err != nil || d <= 0 {
		return def
	}
	return d
}
