package main

import (
	"context"
	"errors"
	"log/slog"
	"net"
	"net/http"
	"net/http/pprof"
	"os"
	"os/signal"
	"strconv"
	"syscall"
	"time"

	"github.com/core-zero/financial-core/internal/api"
	"github.com/core-zero/financial-core/internal/auth"
	"github.com/core-zero/financial-core/internal/cache"
	"github.com/core-zero/financial-core/internal/db"
	"github.com/core-zero/financial-core/internal/ledger"
	"github.com/core-zero/financial-core/internal/telemetry"
	"github.com/core-zero/financial-core/migrations"
)

func main() {
	logger := slog.New(slog.NewJSONHandler(os.Stdout, &slog.HandlerOptions{Level: slog.LevelInfo}))
	ctx, stop := signal.NotifyContext(context.Background(), syscall.SIGINT, syscall.SIGTERM)
	defer stop()

	dsn := envOrDefault("DATABASE_URL", "postgres://corezero:corezero@localhost:5432/corezero?sslmode=disable")
	redisAddr := os.Getenv("REDIS_ADDR")
	httpAddr := envOrDefault("HTTP_ADDR", "127.0.0.1:8080")
	pprofAddr := os.Getenv("PPROF_ADDR")

	poolOpts := db.PoolOptionsFromEnv()
	if os.Getenv("CORE_ZERO_REQUIRE_HARDENED_DB_ROLE") == "true" {
		poolOpts.ForbidPostgresRole = true
	}

	pool, err := db.NewPoolWithRetry(ctx, dsn, poolOpts)
	if err != nil {
		logger.Error("failed to connect postgres", "error", db.RedactError(err, dsn))
		os.Exit(1)
	}
	defer pool.Close()

	if os.Getenv("CORE_ZERO_SKIP_MIGRATIONS") != "true" {
		migPool := pool
		if migDSN := os.Getenv("MIGRATION_DATABASE_URL"); migDSN != "" {
			migOpts := poolOpts
			migOpts.MaxConns = 4
			migOpts.MinConns = 0
			migOpts.ForbidPostgresRole = false
			mp, mpErr := db.NewPoolWithRetry(ctx, migDSN, migOpts)
			if mpErr != nil {
				logger.Error("failed to connect migration postgres", "error", db.RedactError(mpErr, migDSN))
				os.Exit(1)
			}
			migPool = mp
		}
		if err := migrations.Apply(ctx, migPool); err != nil {
			if migPool != pool {
				migPool.Close()
			}
			logger.Error("failed to apply migrations", "error", db.RedactError(err, dsn))
			os.Exit(1)
		}
		if migPool != pool {
			migPool.Close()
		}
	}

	if os.Getenv("CORE_ZERO_REQUIRE_HARDENED_DB_ROLE") == "true" {
		if err := ledger.VerifyRuntimeRoleHardened(ctx, pool); err != nil {
			logger.Error("database runtime role hardening check failed", "error", err)
			os.Exit(1)
		}
	}

	tel, err := telemetry.New("core-zero-financial-core", pool)
	if err != nil {
		logger.Error("failed to initialize telemetry", "error", err)
		os.Exit(1)
	}
	defer func() {
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		_ = tel.Shutdown(shutdownCtx)
	}()

	cacheClient := cache.New(redisAddr, 5*time.Minute)
	if cacheClient != nil {
		defer func() { _ = cacheClient.Close() }()
	}

	svc := ledger.NewService(pool, cacheClient, tel)
	svc.SetHotBatchConfig(hotBatchConfigFromEnv())
	if err := svc.SeedSystemAccounts(ctx); err != nil {
		logger.Error("failed to seed system accounts", "error", err)
		os.Exit(1)
	}

	relay := ledger.NewOutboxRelay(svc, ledger.PublisherFunc(func(ctx context.Context, evt ledger.OutboxEventDTO) error {
		logger.InfoContext(ctx, "outbox_event_published",
			"event_id", evt.ID,
			"event_uid", evt.EventUID,
			"event_type", evt.EventType,
			"aggregate_id", evt.AggregateID,
		)
		return nil
	}), 100)

	go runBackgroundWorkers(ctx, logger, svc, relay)

	tokenKeys, keyErr := auth.ParseKeySet(os.Getenv("CORE_ZERO_TOKEN_KEYS"))
	if keyErr != nil {
		logger.Error("invalid CORE_ZERO_TOKEN_KEYS", "error", keyErr)
		os.Exit(1)
	}
	authCfg := api.AuthConfig{
		ClientAPIKey:     os.Getenv("CORE_ZERO_CLIENT_API_KEY"),
		PayoutAPIKey:     os.Getenv("CORE_ZERO_PAYOUT_API_KEY"),
		AdminAPIKey:      os.Getenv("CORE_ZERO_ADMIN_API_KEY"),
		TokenSecret:      os.Getenv("CORE_ZERO_TOKEN_SECRET"),
		TokenKeys:        tokenKeys,
		TokenIssuer:      os.Getenv("CORE_ZERO_TOKEN_ISSUER"),
		TokenAudience:    os.Getenv("CORE_ZERO_TOKEN_AUDIENCE"),
		RequireJTI:       os.Getenv("CORE_ZERO_REQUIRE_JTI") == "true",
		EnforceScopes:    os.Getenv("CORE_ZERO_ENFORCE_SCOPES") == "true",
		AllowInsecureDev: os.Getenv("CORE_ZERO_ALLOW_INSECURE_DEV") == "true",
	}
	if os.Getenv("CORE_ZERO_ENABLE_REVOCATION_STORE") == "true" {
		authCfg.RevocationStore = auth.NewPGRevocationStore(pool)
	}
	if !authCfg.AllowInsecureDev && (authCfg.AdminAPIKey == "" || (authCfg.ClientAPIKey == "" && authCfg.TokenSecret == "" && len(authCfg.TokenKeys) == 0)) {
		logger.Error("missing auth credentials: set CORE_ZERO_ADMIN_API_KEY and CORE_ZERO_CLIENT_API_KEY or CORE_ZERO_TOKEN_SECRET/CORE_ZERO_TOKEN_KEYS (or CORE_ZERO_ALLOW_INSECURE_DEV=true)")
		os.Exit(1)
	}

	srv := api.NewServer(svc, pool, cacheClient, tel, logger, authCfg)
	srv.SetReadyzTimeout(time.Duration(envIntOrDefault("CORE_ZERO_READYZ_TIMEOUT_MS", 500)) * time.Millisecond)
	httpServer := &http.Server{
		Addr:              httpAddr,
		Handler:           srv.Handler(),
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       15 * time.Second,
		WriteTimeout:      15 * time.Second,
		IdleTimeout:       60 * time.Second,
	}

	go func() {
		logger.Info("core-zero api listening", "addr", httpAddr)
		if err := httpServer.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			logger.Error("http server error", "error", err)
			stop()
		}
	}()

	var pprofServer *http.Server
	if pprofAddr != "" {
		host, _, splitErr := net.SplitHostPort(pprofAddr)
		if splitErr != nil || (host != "127.0.0.1" && host != "localhost" && host != "::1") {
			logger.Error("invalid PPROF_ADDR: loopback host (127.0.0.1, localhost, ::1) required", "addr", pprofAddr)
			os.Exit(1)
		}
		pprofMux := http.NewServeMux()
		pprofMux.HandleFunc("/debug/pprof/", pprof.Index)
		pprofMux.HandleFunc("/debug/pprof/cmdline", pprof.Cmdline)
		pprofMux.HandleFunc("/debug/pprof/profile", pprof.Profile)
		pprofMux.HandleFunc("/debug/pprof/symbol", pprof.Symbol)
		pprofMux.HandleFunc("/debug/pprof/trace", pprof.Trace)
		pprofServer = &http.Server{
			Addr:              pprofAddr,
			Handler:           pprofMux,
			ReadHeaderTimeout: 5 * time.Second,
		}
		go func() {
			logger.Info("core-zero pprof listening", "addr", pprofAddr)
			if err := pprofServer.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
				logger.Warn("pprof server error", "error", err)
			}
		}()
	}

	<-ctx.Done()
	shutdownCtx, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()
	_ = httpServer.Shutdown(shutdownCtx)
	if pprofServer != nil {
		_ = pprofServer.Shutdown(shutdownCtx)
	}
	if err := svc.Close(shutdownCtx); err != nil {
		logger.Warn("hot batcher drain incomplete on shutdown", "error", err)
	}
	logger.Info("core-zero shutdown complete")
}

func runBackgroundWorkers(ctx context.Context, logger *slog.Logger, svc *ledger.Service, relay *ledger.OutboxRelay) {
	outboxTicker := time.NewTicker(time.Duration(envIntOrDefault("CORE_ZERO_OUTBOX_POLL_MS", 500)) * time.Millisecond)
	expiryTicker := time.NewTicker(time.Duration(envIntOrDefault("CORE_ZERO_EXPIRY_POLL_MS", 2000)) * time.Millisecond)
	pruneTicker := time.NewTicker(time.Duration(envIntOrDefault("CORE_ZERO_PRUNE_POLL_MS", 60000)) * time.Millisecond)
	defer outboxTicker.Stop()
	defer expiryTicker.Stop()
	defer pruneTicker.Stop()

	for {
		select {
		case <-ctx.Done():
			return
		case <-outboxTicker.C:
			if _, failed, err := relay.DispatchOnce(ctx); err != nil && !errors.Is(err, context.Canceled) {
				logger.Warn("outbox dispatch error", "error", err)
			} else if failed > 0 {
				logger.Warn("outbox dispatch partial failure", "failed", failed)
			}
		case <-expiryTicker.C:
			if n, err := svc.ExpireReservations(ctx, 100); err != nil && !errors.Is(err, context.Canceled) {
				logger.Warn("reservation expiry error", "error", err)
			} else if n > 0 {
				logger.Info("expired pending reservations", "count", n)
			}
		case <-pruneTicker.C:
			if n, err := svc.PruneExpiredIdempotencyKeys(ctx, 1000); err != nil && !errors.Is(err, context.Canceled) {
				logger.Warn("idempotency prune error", "error", err)
			} else if n > 0 {
				logger.Info("pruned expired idempotency keys", "count", n)
			}
		}
	}
}

func envOrDefault(key, def string) string {
	if v := os.Getenv(key); v != "" {
		return v
	}
	return def
}

func envIntOrDefault(key string, def int) int {
	if raw := os.Getenv(key); raw != "" {
		if v, err := strconv.Atoi(raw); err == nil && v > 0 {
			return v
		}
	}
	return def
}

func hotBatchConfigFromEnv() ledger.HotBatchConfig {
	cfg := ledger.DefaultHotBatchConfig()
	cfg.Enabled = os.Getenv("CORE_ZERO_HOT_BATCH_ENABLED") == "true"
	cfg.MaxBatchSize = envIntOrDefault("CORE_ZERO_HOT_BATCH_MAX_SIZE", cfg.MaxBatchSize)
	if ms := envIntOrDefault("CORE_ZERO_HOT_BATCH_WINDOW_MS", 0); ms > 0 {
		cfg.MaxWindow = time.Duration(ms) * time.Millisecond
	}
	cfg.MaxQueuePerWallet = envIntOrDefault("CORE_ZERO_HOT_BATCH_MAX_QUEUE", cfg.MaxQueuePerWallet)
	cfg.MaxLanes = envIntOrDefault("CORE_ZERO_HOT_BATCH_MAX_LANES", cfg.MaxLanes)
	return cfg
}
