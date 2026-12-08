package testutil

import (
	"context"
	"fmt"
	"time"

	"github.com/testcontainers/testcontainers-go"
	"github.com/testcontainers/testcontainers-go/modules/postgres"
	tcredis "github.com/testcontainers/testcontainers-go/modules/redis"
	"github.com/testcontainers/testcontainers-go/wait"
)

func dockerAvailable(ctx context.Context) bool {
	probeCtx, cancel := context.WithTimeout(ctx, 1500*time.Millisecond)
	defer cancel()
	p, err := testcontainers.NewDockerProvider()
	if err != nil {
		return false
	}
	defer func() { _ = p.Close() }()
	_, err = p.DaemonHost(probeCtx)
	if err != nil {
		return false
	}
	return p.Health(probeCtx) == nil
}

func startViaTestcontainers(ctx context.Context) (pgDSN string, redisAddr string, cleanup func(), err error) {
	pgContainer, err := postgres.Run(ctx,
		"postgres:17-alpine",
		postgres.WithDatabase("corezero_test"),
		postgres.WithUsername("corezero"),
		postgres.WithPassword("corezero"),
		testcontainers.WithWaitStrategy(
			wait.ForLog("database system is ready to accept connections").
				WithOccurrence(2).
				WithStartupTimeout(30*time.Second),
		),
	)
	if err != nil {
		return "", "", nil, fmt.Errorf("start testcontainers postgres: %w", err)
	}

	dsn, err := pgContainer.ConnectionString(ctx, "sslmode=disable")
	if err != nil {
		_ = testcontainers.TerminateContainer(pgContainer)
		return "", "", nil, err
	}

	redisContainer, err := tcredis.Run(ctx, "redis:7-alpine")
	if err != nil {
		_ = testcontainers.TerminateContainer(pgContainer)
		return "", "", nil, fmt.Errorf("start testcontainers redis: %w", err)
	}

	rAddr, err := redisContainer.Endpoint(ctx, "")
	if err != nil {
		_ = testcontainers.TerminateContainer(redisContainer)
		_ = testcontainers.TerminateContainer(pgContainer)
		return "", "", nil, err
	}

	return dsn, rAddr, func() {
		tCtx, cancel := context.WithTimeout(context.Background(), 15*time.Second)
		defer cancel()
		_ = testcontainers.TerminateContainer(redisContainer)
		_ = testcontainers.TerminateContainer(pgContainer)
		_ = tCtx
	}, nil
}
