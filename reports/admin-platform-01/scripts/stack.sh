#!/usr/bin/env bash
# Stack descartável ADMIN-PLATFORM-01 — somente 127.0.0.1, dados sintéticos, segredos gerados localmente.
# Uso: stack.sh init | start | stop
set -euo pipefail
S=/home/curto-circuito/Documentos/DEV/.cassino-admin-platform-01-stack
R=/home/curto-circuito/Documentos/DEV/Cassino-admin-platform-01
PG_PORT=15660 REDIS_PORT=16660 FC_PORT=18660 GE_PORT=18661 SIM_PORT=18662 BO_PORT=4023 PL_PORT=4022 RV_PORT=4024
H=127.0.0.1
umask 077
cd "$R"  # mise.toml do repo fixa PostgreSQL 17.12 e Redis

gen() { openssl rand -hex 32; }

init() {
  [ -f "$S/secrets.env" ] || {
    {
      echo "PG_SUPER_PASS=$(gen)"
      for k in CZ_FC_RUNTIME_PASSWORD CZ_FC_MIGRATOR_PASSWORD CZ_FC_BACKUP_PASSWORD CZ_FC_READONLY_PASSWORD CZ_FC_AUDITOR_PASSWORD CZ_FC_RECONCILER_PASSWORD CZ_FC_MONITOR_PASSWORD IGC_LAB_TOTP_SEED \
        CORE_ZERO_CLIENT_API_KEY CORE_ZERO_PAYOUT_API_KEY CORE_ZERO_ADMIN_API_KEY CORE_ZERO_TOKEN_SECRET GAME_ENGINE_ADMIN_KEY \
        GAME_ENGINE_TOKEN_SECRET PAM_INTERNAL_BFF_SECRET IGC_JWT_SECRET IGC_ADMIN_JWT_SECRET IGC_PLAYER_JWT_SECRET; do echo "$k=$(gen)"; done
      echo "GAME_ENGINE_SEED_WAL_KEY_HEX=$(gen)"; echo "IGC_LAB_DEFAULT_PASSWORD=Lab-$(openssl rand -hex 10)#Zq7"
    } > "$S/secrets.env"
  }
  set -a; . "$S/secrets.env"; set +a
  rm -rf "$S/pgdata"; mkdir -p "$S/pgsock" "$S/ge-data" "$S/pam"
  printf '%s' "$PG_SUPER_PASS" > "$S/pgpass.tmp"
  initdb -D "$S/pgdata" -U postgres --auth=scram-sha-256 --pwfile="$S/pgpass.tmp" --encoding=UTF8 --locale=C.UTF-8 >"$S/logs/initdb.log"
  rm -f "$S/pgpass.tmp"
  start_pg
  PGPASSWORD="$PG_SUPER_PASS" psql -h $H -p $PG_PORT -U postgres -qc "CREATE DATABASE corezero_integration" postgres
  local dsn="postgres://postgres:${PG_SUPER_PASS}@$H:$PG_PORT/corezero_integration?sslmode=disable"
  MIGRATION_DATABASE_URL="$dsn" CORE_ZERO_FORBID_POSTGRES_ROLE=false "$S/bin/migrate" -action=apply -allow-admin-role=true >"$S/logs/migrate.log" 2>&1
  MIGRATION_DATABASE_URL="$dsn" CORE_ZERO_FORBID_POSTGRES_ROLE=false "$S/bin/migrate" -action=rotate-passwords -allow-admin-role=true >>"$S/logs/migrate.log" 2>&1
  stop_pg
}

start_pg() {
  pg_ctl -D "$S/pgdata" -l "$S/logs/postgres.log" -w -o "-h $H -p $PG_PORT -k $S/pgsock -c password_encryption=scram-sha-256" start >/dev/null
}
stop_pg() { pg_ctl -D "$S/pgdata" -m fast stop >/dev/null 2>&1 || true; }

bg() { local name=$1; shift; nohup "$@" >"$S/logs/$name.log" 2>&1 & echo $! >"$S/$name.pid"; }

start() {
  set -a; . "$S/secrets.env"; set +a
  export REAL_MONEY_ENABLED=false SYNTHETIC_DATA_ONLY=true TZ=UTC
  start_pg
  bg redis redis-server --bind $H --port $REDIS_PORT --save "" --appendonly no --protected-mode yes
  # Financial Core — role runtime endurecida, nunca postgres
  HTTP_ADDR=$H:$FC_PORT DATABASE_URL="postgres://cz_fc_runtime:${CZ_FC_RUNTIME_PASSWORD}@$H:$PG_PORT/corezero_integration?sslmode=disable" \
  REDIS_ADDR=$H:$REDIS_PORT CORE_ZERO_SKIP_MIGRATIONS=true CORE_ZERO_REQUIRE_HARDENED_DB_ROLE=true CORE_ZERO_FORBID_POSTGRES_ROLE=true \
  CORE_ZERO_ENABLE_REVOCATION_STORE=true CORE_ZERO_REQUIRE_JTI=true CORE_ZERO_ENFORCE_SCOPES=true CORE_ZERO_ALLOW_INSECURE_DEV=false \
  CORE_ZERO_TOKEN_ISSUER=core-zero-pam CORE_ZERO_TOKEN_AUDIENCE=core-zero-financial-core \
    bg financial-core "$S/bin/core-zero"
  sleep 2
  HTTP_ADDR=$H:$GE_PORT DATA_DIR="$S/ge-data" RUN_RECOVERY_ON_STARTUP=true FINANCIAL_CORE_URL=http://$H:$FC_PORT \
  FINANCIAL_CORE_API_KEY=$CORE_ZERO_CLIENT_API_KEY FINANCIAL_CORE_PAYOUT_API_KEY=$CORE_ZERO_PAYOUT_API_KEY FINANCIAL_CORE_CURRENCY=FCRED \
  FINANCIAL_CORE_HOUSE_OWNER_ID=system:house GAME_ENGINE_TOKEN_ISSUER=core-zero-pam GAME_ENGINE_TOKEN_AUDIENCE=core-zero-game-engine GAME_ENGINE_REQUIRE_JTI=true \
    bg game-engine "$S/bin/game-engine-server"
  SIM_REPORT_ADDR=$H:$SIM_PORT SIM_REPORTS_DIR="$R/reports/stats" SIM_FIXTURES_DIR="$R/contracts" SIM_REPORT_ALLOWED_ORIGINS=http://$H:$PL_PORT \
    bg sim-report "$S/bin/sim-report-server"
  start_backoffice
  start_player
}

start_backoffice() {
  (cd "$R/apps/backoffice" && NODE_ENV=production HOSTNAME=$H PORT=$BO_PORT FINANCIAL_CORE_BASE_URL=http://$H:$FC_PORT GAME_ENGINE_BASE_URL=http://$H:$GE_PORT \
    PLAYER_FRONTEND_BASE_URL=http://$H:$PL_PORT FINANCIAL_CORE_CLIENT_API_KEY=$CORE_ZERO_CLIENT_API_KEY FINANCIAL_CORE_ADMIN_API_KEY=$CORE_ZERO_ADMIN_API_KEY \
    FINANCIAL_CORE_TOKEN_SECRET=$CORE_ZERO_TOKEN_SECRET FINANCIAL_CORE_TOKEN_ISSUER=core-zero-pam FINANCIAL_CORE_TOKEN_AUDIENCE=core-zero-financial-core \
    IGC_ALLOW_EPHEMERAL_LAB_SECRET=false IGC_ENFORCE_ADMIN_MFA=true IGC_FORCE_SECURE_COOKIE=false IGC_TRUST_PROXY=false IGC_DB_PATH="$S/pam/pam.db" IGC_ALLOW_SYNTHETIC_SEED=true PLAYER_INTERNAL_URL=http://$H:$PL_PORT IGC_MONITOR_REDIS_ADDR=$H:$REDIS_PORT \
    bg backoffice ./node_modules/.bin/next start -H $H -p $BO_PORT)
}

start_player() {
  set -a; . "$S/secrets.env"; set +a
  (cd "$R/apps/player" && NODE_ENV=production HOSTNAME=$H PORT=$PL_PORT FINANCIAL_CORE_BASE_URL=http://$H:$FC_PORT GAME_ENGINE_BASE_URL=http://$H:$GE_PORT \
    SIM_REPORT_BASE_URL=http://$H:$SIM_PORT PAM_BASE_URL=http://$H:$BO_PORT PLAYER_FORCE_SECURE_COOKIE=false PLAYER_REQUEST_TIMEOUT_MS=5000 PLAYER_MAX_RETRIES=1 \
    bg player ./node_modules/.bin/next start -H $H -p $PL_PORT)
}

build() {
  (cd "$R/apps/backoffice" && NODE_ENV=production ./node_modules/.bin/next build >"$S/logs/backoffice-build.log" 2>&1) || { echo build backoffice falhou; return 1; }
  (cd "$R/apps/player" && NODE_ENV=production ./node_modules/.bin/next build >"$S/logs/player-build.log" 2>&1) || { echo build player falhou; return 1; }
}

restart-backoffice() {
  [ -f "$S/backoffice.pid" ] && kill "$(cat "$S/backoffice.pid")" 2>/dev/null || true; sleep 1
  set -a; . "$S/secrets.env"; set +a
  export REAL_MONEY_ENABLED=false SYNTHETIC_DATA_ONLY=true TZ=UTC
  start_backoffice
}

restart-player() {
  [ -f "$S/player.pid" ] && kill "$(cat "$S/player.pid")" 2>/dev/null || true; sleep 1
  (cd "$R/apps/player" && NODE_ENV=production ./node_modules/.bin/next build >"$S/logs/player-build.log" 2>&1) || { echo build falhou; return 1; }
  start_player
}

totp() { node "$S/totp.mjs" "$S" "${1:-admin.one@lab.igaming.test}"; }

review() {
  [ -f "$S/review.pid" ] && kill "$(cat "$S/review.pid")" 2>/dev/null; bg review python3 -m http.server --bind $H $RV_PORT -d "$R/reports/admin-platform-01"
}

stop() {
  for n in review player backoffice sim-report game-engine financial-core redis; do
    [ -f "$S/$n.pid" ] && kill "$(cat "$S/$n.pid")" 2>/dev/null || true; rm -f "$S/$n.pid"
  done
  stop_pg
}

"$@"
