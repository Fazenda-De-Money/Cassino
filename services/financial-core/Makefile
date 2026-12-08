.PHONY: sqlc build test fuzz bench up down dev-local local-start local-stop local-status local-health local-logs profile k6-load contract-qa

sqlc:
	mise exec -- sqlc generate

build:
	mise exec -- go build -o bin/core-zero ./cmd/core-zero

test:
	mise exec -- go test -race -count=1 ./...

fuzz:
	mise exec -- go test -fuzz=FuzzValidateBalancedEntries -fuzztime=5s ./internal/domain
	mise exec -- go test -fuzz=FuzzCanonicalRequestHash -fuzztime=5s ./internal/domain
	mise exec -- go test -fuzz=FuzzHTTPTransferPayload -fuzztime=5s ./internal/api

bench:
	mise exec -- go run ./cmd/bench

up:
	docker compose up -d --build

down:
	docker compose down -v

dev-local:
	@echo "Iniciando PostgreSQL 17 e Redis locais via mise..."
	@mkdir -p .pgdata .redisdata
	@if [ ! -f .pgdata/PG_VERSION ]; then mise exec -- initdb -D .pgdata -U postgres --auth=trust; fi
	@mise exec -- pg_ctl -D .pgdata -l .pgdata/postgres.log -o "-p 5432 -c max_connections=200" start
	@mise exec -- redis-server --daemonize yes --port 6379 --dir .redisdata --pidfile .redisdata/redis.pid
	@mise exec -- psql -h localhost -U postgres -tc "SELECT 1 FROM pg_database WHERE datname='corezero'" | grep -q 1 || mise exec -- psql -h localhost -U postgres -c "CREATE DATABASE corezero;"
	DATABASE_URL="postgres://postgres@localhost:5432/corezero?sslmode=disable" REDIS_ADDR="localhost:6379" mise exec -- go run ./cmd/core-zero

local-start:
	./scripts/local/start.sh

local-stop:
	./scripts/local/stop.sh

local-status:
	./scripts/local/status.sh

local-health:
	./scripts/local/health.sh

local-logs:
	./scripts/local/logs.sh

profile:
	mise exec -- go run ./cmd/profile --out .runtime/profiles/latest

k6-load:
	mise exec -- k6 run scripts/bench/k6-wallet-load.js

contract-qa:
	./scripts/nextgen/contract-qa.sh
