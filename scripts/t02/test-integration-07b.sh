#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"
cd "$ROOT_DIR"

export AJV2020_PATH="${AJV2020_PATH:-/home/curto-circuito/Documentos/DEV/core-zero/node_modules/.pnpm/ajv@8.20.0/node_modules/ajv/dist/2020.js}"

echo "=== [SECTION A — FIXTURE / UNIT / CONTRACT / CLEAN INSTALL] ==="
./scripts/t02/verify-sdk-distribution.sh
./scripts/t02/validate-consumer-lab.sh
echo "=== [SECTION A] Executando consumer-lab/examples/integration-lab.ts (SYNTHETIC_FIXTURE) ==="
node consumer-lab/examples/integration-lab.ts >/dev/null
echo "INTEGRATION_LAB_FIXTURE_OK"

echo "=== [SECTION A] Executando Go test suite (-race) ==="
mise exec -- go test -race -count=1 ./...

echo "=== [SECTION B — LIVE LOOPBACK SERVICES] ==="
TMP_RUN="$(mktemp -d /tmp/cz-07b-live-XXXXXX)"
SIM_PORT=18181
GE_PORT=18081
FC_URL="${FINANCIAL_CORE_URL:-http://127.0.0.1:8080}"

cleanup() {
  T02_RUNTIME_DIR="$TMP_RUN" ./scripts/t02/stop.sh >/dev/null 2>&1 || true
  T02_RUNTIME_DIR="$TMP_RUN" ./scripts/t02/sim-stop.sh >/dev/null 2>&1 || true
  rm -rf "$TMP_RUN"
}
trap cleanup EXIT

echo "--- [SECTION B.1] Verificando dependência externa Financial Core (${FC_URL}) readonly ---"
curl -sf "${FC_URL}/healthz" | grep -q '"ok"'
curl -sf "${FC_URL}/readyz" | grep -q '"ready"'
echo "LIVE_FINANCIAL_CORE_DEPENDENCY_OK"

echo "--- [SECTION B.2] Subindo sim-report-server temporário em 127.0.0.1:${SIM_PORT} ---"
T02_RUNTIME_DIR="$TMP_RUN" SIM_REPORT_ADDR="127.0.0.1:${SIM_PORT}" SIM_REPORTS_DIR="$TMP_RUN/reports/stats" ./scripts/t02/sim-start.sh

EPHEMERAL_SECRET="$(python3 -c 'import secrets; print(secrets.token_hex(24))')"
EPHEMERAL_ADMIN="$(python3 -c 'import secrets; print(secrets.token_hex(16))')"
EPHEMERAL_FC_KEY="$(python3 -c 'import secrets; print(secrets.token_hex(16))')"

echo "--- [SECTION B.3] Subindo game-engine-server temporário em 127.0.0.1:${GE_PORT} ---"
T02_RUNTIME_DIR="$TMP_RUN" \
HTTP_ADDR="127.0.0.1:${GE_PORT}" \
FINANCIAL_CORE_URL="$FC_URL" \
FINANCIAL_CORE_API_KEY="$EPHEMERAL_FC_KEY" \
GAME_ENGINE_ADMIN_KEY="$EPHEMERAL_ADMIN" \
GAME_ENGINE_TOKEN_SECRET="$EPHEMERAL_SECRET" \
GAME_ENGINE_REQUIRE_JTI="true" \
GAME_ENGINE_REVOKED_JTIS="jti-revoked-07b" \
./scripts/t02/start.sh

curl -sf "http://127.0.0.1:${GE_PORT}/readyz" | grep -q '"financial_core":"up"'
echo "LIVE_GAME_ENGINE_READYZ_OK"

echo "--- [SECTION B.4] Executando integration-lab.ts contra :${SIM_PORT} LIVE_READ_ONLY ---"
SIM_REPORT_URL="http://127.0.0.1:${SIM_PORT}" \
SIM_EXPERIMENT_ID="exp-07b-local-seed" \
node consumer-lab/examples/integration-lab.ts >/dev/null
echo "INTEGRATION_LAB_LIVE_SIMSERVICE_OK"

echo "--- [SECTION B.5] Matriz HTTP Live: Auth 06A/07B, Cross-Audience e SimService Provenance ---"
python3 - "$GE_PORT" "$SIM_PORT" "$FC_URL" "$EPHEMERAL_SECRET" <<'PY'
import base64, hashlib, hmac, json, sys, time, urllib.error, urllib.request

ge_port, sim_port, fc_url, secret = int(sys.argv[1]), int(sys.argv[2]), sys.argv[3], sys.argv[4]
now = int(time.time())

def sign(claims: dict) -> str:
    hdr = base64.urlsafe_b64encode(json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode()).rstrip(b"=")
    pay = base64.urlsafe_b64encode(json.dumps(claims, separators=(",", ":")).encode()).rstrip(b"=")
    inp = hdr + b"." + pay
    sig = base64.urlsafe_b64encode(hmac.new(secret.encode(), inp, hashlib.sha256).digest()).rstrip(b"=")
    return (inp + b"." + sig).decode()

def req(method: str, url: str, body=None, headers=None):
    data = json.dumps(body).encode() if body is not None else None
    hdrs = dict(headers or {})
    if body is not None:
        hdrs["Content-Type"] = "application/json"
    r = urllib.request.Request(url, data=data, headers=hdrs, method=method)
    try:
        with urllib.request.urlopen(r, timeout=5) as resp:
            return resp.status, dict(resp.headers), json.loads(resp.read().decode())
    except urllib.error.HTTPError as e:
        raw = e.read().decode()
        return e.code, dict(e.headers), json.loads(raw) if raw.startswith("{") else raw

ge_base = f"http://127.0.0.1:{ge_port}"
sim_base = f"http://127.0.0.1:{sim_port}"

alice_tok = sign({"iss": "core-zero-pam", "aud": "core-zero-game-engine", "sub": "player-alice", "role": "player", "scopes": ["game:session:write", "game:round:play", "game:round:read"], "jti": "jti-alice-07b", "iat": now, "exp": now + 300})
bob_tok = sign({"iss": "core-zero-pam", "aud": "core-zero-game-engine", "sub": "player-bob", "role": "player", "scopes": ["game:session:write", "game:round:read"], "jti": "jti-bob-07b", "iat": now, "exp": now + 300})

st, _, _ = req("POST", f"{ge_base}/v1/sessions", {"player_id": "player-alice"}, {"Authorization": f"Bearer {alice_tok}"})
assert st == 201, f"alice session want 201 got {st}"

# Cross-user Alice JWT -> Bob session_id -> 403
st, _, _ = req("POST", f"{ge_base}/v1/sessions", {"player_id": "player-bob"}, {"Authorization": f"Bearer {alice_tok}"})
assert st == 403, f"alice->bob session want 403 got {st}"

# Cross-audience (GE token on live FC :8080) -> 401
st, _, _ = req("GET", f"{fc_url}/v1/owners/player-alice/wallet?currency=FCRED", headers={"Authorization": f"Bearer {alice_tok}"})
assert st == 401, f"GE JWT on live FC :8080 want 401 got {st}"

# Bad cases on live GE :18081
cases = [
    ("fc_aud", sign({"iss": "core-zero-pam", "aud": "core-zero-financial-core", "sub": "player-alice", "role": "player", "scopes": ["game:session:write"], "jti": "j1", "iat": now, "exp": now + 300}), 401),
    ("bad_iss", sign({"iss": "evil", "aud": "core-zero-game-engine", "sub": "player-alice", "role": "player", "scopes": ["game:session:write"], "jti": "j2", "iat": now, "exp": now + 300}), 401),
    ("expired", sign({"iss": "core-zero-pam", "aud": "core-zero-game-engine", "sub": "player-alice", "role": "player", "scopes": ["game:session:write"], "jti": "j3", "iat": now - 600, "exp": now - 120}), 401),
    ("future_nbf", sign({"iss": "core-zero-pam", "aud": "core-zero-game-engine", "sub": "player-alice", "role": "player", "scopes": ["game:session:write"], "jti": "j4", "iat": now, "nbf": now + 180, "exp": now + 600}), 401),
    ("missing_jti", sign({"iss": "core-zero-pam", "aud": "core-zero-game-engine", "sub": "player-alice", "role": "player", "scopes": ["game:session:write"], "iat": now, "exp": now + 300}), 401),
    ("revoked_jti", sign({"iss": "core-zero-pam", "aud": "core-zero-game-engine", "sub": "player-alice", "role": "player", "scopes": ["game:session:write"], "jti": "jti-revoked-07b", "iat": now, "exp": now + 300}), 401),
    ("insufficient_scope", sign({"iss": "core-zero-pam", "aud": "core-zero-game-engine", "sub": "player-alice", "role": "player", "scopes": ["game:round:read"], "jti": "j5", "iat": now, "exp": now + 300}), 403),
]
for label, tok, want in cases:
    code, _, _ = req("POST", f"{ge_base}/v1/sessions", {"player_id": "player-alice"}, {"Authorization": f"Bearer {tok}"})
    assert code == want, f"{label}: want {want} got {code}"

# SimService live checks on :18181
st, hdrs, dist = req("GET", f"{sim_base}/v1/models/roulette_eu/distribution")
assert st == 200 and dist.get("data_source") == "LIVE_READ_ONLY" and len(dist.get("possible_outcomes", [])) > 0
assert all(0.0 <= pt["cumulative_prob"] <= 1.0 for pt in dist["paytable_cdf"])

st, hdrs, fix = req("GET", f"{sim_base}/v1/fixtures/coinflip-win")
assert st == 200 and fix.get("data_source") == "SYNTHETIC_FIXTURE" and "NAO certificam" in fix.get("hash_integrity_disclaimer", "")

st, _, sims = req("GET", f"{sim_base}/v1/simulations")
assert st == 200 and sims.get("data_source") == "LIVE_READ_ONLY" and any(e["experiment_id"] == "exp-07b-local-seed" for e in sims["experiments"])

st, _, _ = req("GET", f"{sim_base}/v1/simulations/exp-07b-local-seed")
assert st == 200

st, hdrs, ver = req("POST", f"{sim_base}/v1/verify", {
    "server_seed_hex": "00" * 32,
    "expected_server_seed_hash": "11" * 32,
    "client_seed": "c",
    "nonce": 1,
    "model_id": "coinflip",
    "model_version": "v1.0.0",
    "expected_spec_digest": "19d804a1d37372ac032146c6c1392833ea079db889cfb14173f00b9e78ae01e8",
    "stake": 100,
    "bet_params": {"choice": "CARA"},
    "expected_outcome": {"model_id": "coinflip", "model_version": "v1.0.0", "spec_digest": "19d804a1d37372ac032146c6c1392833ea079db889cfb14173f00b9e78ae01e8", "mode": "STANDARD", "label": "WIN_MATCH", "value": "CARA", "won": True, "multiplier_num": 196, "multiplier_den": 100},
    "expected_payout": 196,
})
assert st == 200 and ver.get("valid") is False and "X-Core-Zero-Hash-Disclaimer" in hdrs

print("LIVE_AUTH_AND_SIMSERVICE_MATRIX_OK")
PY

cleanup
trap - EXIT
(! ss -ltnH "sport = :${GE_PORT}" 2>/dev/null | grep -q .)
(! ss -ltnH "sport = :${SIM_PORT}" 2>/dev/null | grep -q .)
echo "ALL_07B_INTEGRATION_TESTS_OK"
