package testutil

import (
	"context"
	"fmt"
	"net"
	"os"
	"os/exec"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/core-zero/financial-core/migrations"
	"github.com/jackc/pgx/v5/pgxpool"
	"github.com/redis/go-redis/v9"
)

// Env provê PostgreSQL 17 real e Redis real (via DSN externo, testcontainers-go ou binários locais).
type Env struct {
	PGDSN     string
	RedisAddr string
	Pool      *pgxpool.Pool
	Mode      string

	redisCmd     *exec.Cmd
	cleanupFuncs []func()
}

func StartEnv(ctx context.Context, maxConns int32) (*Env, error) {
	if maxConns <= 0 {
		maxConns = 64
	}

	env := &Env{}

	if externalDSN := os.Getenv("CORE_ZERO_TEST_DSN"); externalDSN != "" {
		env.PGDSN = externalDSN
		env.RedisAddr = os.Getenv("CORE_ZERO_TEST_REDIS")
		env.Mode = "external_dsn"
	} else if dockerAvailable(ctx) {
		dsn, rAddr, cleanup, err := startViaTestcontainers(ctx)
		if err != nil {
			return nil, err
		}
		env.PGDSN = dsn
		env.RedisAddr = rAddr
		env.Mode = "testcontainers"
		env.cleanupFuncs = append(env.cleanupFuncs, cleanup)
	} else {
		if err := env.startLocalBinaries(ctx); err != nil {
			env.Close()
			return nil, err
		}
		env.Mode = "local_mise_pg17_redis8"
	}

	cfg, err := pgxpool.ParseConfig(env.PGDSN)
	if err != nil {
		env.Close()
		return nil, err
	}
	cfg.MaxConns = maxConns
	cfg.MinConns = 2
	cfg.MaxConnLifetime = 30 * time.Minute
	cfg.MaxConnIdleTime = 5 * time.Minute
	cfg.HealthCheckPeriod = 30 * time.Second

	pool, err := pgxpool.NewWithConfig(ctx, cfg)
	if err != nil {
		env.Close()
		return nil, err
	}
	env.Pool = pool
	env.cleanupFuncs = append(env.cleanupFuncs, pool.Close)

	if err := migrations.Apply(ctx, pool); err != nil {
		env.Close()
		return nil, err
	}
	return env, nil
}

// StopRedis derruba propositalmente o Redis para testes de indisponibilidade/fail-open.
func (e *Env) StopRedis() error {
	if e.redisCmd == nil || e.redisCmd.Process == nil {
		return nil
	}
	err := e.redisCmd.Process.Kill()
	_, _ = e.redisCmd.Process.Wait()
	e.redisCmd = nil
	return err
}

func (e *Env) Close() {
	for i := len(e.cleanupFuncs) - 1; i >= 0; i-- {
		e.cleanupFuncs[i]()
	}
}

func (e *Env) startLocalBinaries(ctx context.Context) error {
	tmpDir, err := os.MkdirTemp("", "core-zero-env-*")
	if err != nil {
		return err
	}
	e.cleanupFuncs = append(e.cleanupFuncs, func() { _ = os.RemoveAll(tmpDir) })

	pgPort, err := freePort()
	if err != nil {
		return err
	}
	pgData := filepath.Join(tmpDir, "pgdata")
	pgSock := filepath.Join(tmpDir, "pgsock")
	if err := os.MkdirAll(pgSock, 0o750); err != nil {
		return err
	}

	initCmd := exec.CommandContext(ctx, "initdb",
		"-D", pgData,
		"-U", "postgres",
		"--auth=trust",
		"--encoding=UTF8",
		"--locale=C.UTF-8",
	)
	if out, err := initCmd.CombinedOutput(); err != nil {
		return fmt.Errorf("initdb failed: %w: %s", err, string(out))
	}

	extraConf := fmt.Sprintf("\nport = %d\nunix_socket_directories = '%s'\nmax_connections = 250\nsynchronous_commit = on\nshared_buffers = 128MB\n", pgPort, pgSock)
	pgRoot, rErr := os.OpenRoot(pgData)
	if rErr != nil {
		return rErr
	}
	f, err := pgRoot.OpenFile("postgresql.conf", os.O_APPEND|os.O_WRONLY, 0o600)
	_ = pgRoot.Close()
	if err != nil {
		return err
	}
	_, wErr := f.WriteString(extraConf)
	_ = f.Close()
	if wErr != nil {
		return wErr
	}

	pgLog := filepath.Join(tmpDir, "postgres.log")
	startCmd := exec.CommandContext(ctx, "pg_ctl", "-D", pgData, "-l", pgLog, "-w", "start")
	if out, err := startCmd.CombinedOutput(); err != nil {
		return fmt.Errorf("pg_ctl start failed: %w: %s", err, string(out))
	}
	e.cleanupFuncs = append(e.cleanupFuncs, func() {
		stopCmd := exec.Command("pg_ctl", "-D", pgData, "-m", "immediate", "-w", "stop")
		_ = stopCmd.Run()
	})

	createDB := exec.CommandContext(ctx, "createdb", "-h", "127.0.0.1", "-p", strconv.Itoa(pgPort), "-U", "postgres", "corezero")
	if out, err := createDB.CombinedOutput(); err != nil {
		return fmt.Errorf("createdb failed: %w: %s", err, string(out))
	}
	e.PGDSN = fmt.Sprintf("postgres://postgres@127.0.0.1:%d/corezero?sslmode=disable", pgPort)

	// Inicia Redis real se disponível no PATH.
	if _, lookErr := exec.LookPath("redis-server"); lookErr == nil {
		rPort, err := freePort()
		if err != nil {
			return err
		}
		rDir := filepath.Join(tmpDir, "redis")
		if err := os.MkdirAll(rDir, 0o750); err != nil {
			return err
		}
		rCmd := exec.Command("redis-server",
			"--port", strconv.Itoa(rPort),
			"--bind", "127.0.0.1",
			"--dir", rDir,
			"--save", "",
			"--appendonly", "no",
		)
		if err := rCmd.Start(); err != nil {
			return fmt.Errorf("start redis-server: %w", err)
		}
		e.redisCmd = rCmd
		e.cleanupFuncs = append(e.cleanupFuncs, func() { _ = e.StopRedis() })

		rAddr := fmt.Sprintf("127.0.0.1:%d", rPort)
		if err := waitRedis(ctx, rAddr); err != nil {
			return err
		}
		e.RedisAddr = rAddr
	}
	return nil
}

func waitRedis(ctx context.Context, addr string) error {
	rdb := redis.NewClient(&redis.Options{Addr: addr})
	defer func() { _ = rdb.Close() }()

	deadline := time.Now().Add(5 * time.Second)
	for time.Now().Before(deadline) {
		if err := rdb.Ping(ctx).Err(); err == nil {
			return nil
		}
		time.Sleep(25 * time.Millisecond)
	}
	return fmt.Errorf("redis at %s did not respond in time (addr=%s)", strings.TrimSpace(addr), addr)
}

func freePort() (int, error) {
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		return 0, err
	}
	defer func() { _ = ln.Close() }()
	return ln.Addr().(*net.TCPAddr).Port, nil
}
