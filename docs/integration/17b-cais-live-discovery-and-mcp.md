# Discovery Autenticado CAIS, Configuração MCP e RBAC — Missão 17B (T2)

- **Endpoint alvo:** `https://cais.in100tiva.com` (`MCP: https://cais.in100tiva.com/mcp`)
- **Operações executadas:** estritamente **somente leitura** (`GET` + MCP `initialize`/`tools/list`/read-only `tools/call`). Zero mutações remotas.

---

## 1. Conectividade, TLS e Versão Confirmada

| Parâmetro | Resultado Medido Ao Vivo |
|---|---|
| TLS / Cifra | `TLSv1.3` / `TLS_AES_128_GCM_SHA256` |
| Certificado | `CN=cais.in100tiva.com`, emissor `Let's Encrypt YE1`, validade `2026-12-02` a `2027-03-02` |
| `/healthz` | `HTTP 200` (`ok`) |
| Versão CAIS | `cais v0.1.0` com protocolo MCP `2024-11-05` e **16 tools** -> corresponde ao `main` SHA **`780be41c65038c10cd21544a8bad7a99e1d74129`** (`PR #33`, evolução frente ao `b4347ad7...` de 9 tools) |
| Servidor Host | CPU `19.1%–42.6%` · RAM `5.57 / 32.09 GB` (~`26.5 GiB` livres) · Disco `253.2 / 491.01 GB` (~`237.8 GB` livres) · Uptime `1636694 s` (~`18.9` dias) |

---

## 2. Identidade, Permissões e Inventário (Somente Leitura)

- **Token atual (`GET /api/auth/me`):** `user.id = 2`, `role = "admin"`, CRUD nos 15 recursos (`alerts`, `apps`, `backups`, `databases`, `integrations`, `nodes`, `oauth`, `projects`, `registries`, `secrets`, `settings`, `templates`, `tls`, `tokens`, `users`) + `audit:read`.
- **Alertas de segurança na conta:**
  1. `totp_enabled = false` — ativar 2FA/TOTP antes de homologação.
  2. Token com `role=admin` tem escopo administrativo amplo (e foi transmitido no prompt inicial) — **rotacionar imediatamente**, emitir token de escopo menor (`read` / `deploy`) para rotina diária e armazenar fora do Git.
- **Inventário existente (preservado sem modificação):**
  - Projetos: `1` (`Default`, slug `default`) · Ambientes: `1` (`production`)
  - Apps existentes (terceiros, não tocar): `demo-cais` (`image`), `lp-curso` (`git`), `umami` (`image`)
  - Bancos existentes (terceiros): `umami-db` (`postgres:17-alpine`, `cais-db-umami-db`, rede `cais-proj-default`, `public_port = null`)
  - Backups: target `1` (`local-vps`), schedule `1` (`umami-db diário`) · `volumes/orphans`: `0` · `secrets/providers`: `0` · `nodes`: `0`
  - Integrações ativas: **Cloudflare** (`account_id = 0b683e8c1e5c27f5a3c26c9d6628e2e3`, zona `in100tiva.com` `plan=free`, `apps_base_domain = apps.in100tiva.com`, **`cf_access_aud = null`**, **`cf_access_team_domain = null`**) e **GitHub App** (`cais-in100tiva`, `app_id = 6032570`).

---

## 3. Configuração MCP e Guardrails (`AntiGravity`)

- **Transporte configurado:** Stdio-HTTPS via [`deploy/cais/cais-mcp-bridge.py`](../../deploy/cais/cais-mcp-bridge.py) registrado em `/home/curto-circuito/.gemini/config/mcp_config.json` sob `"cais"`, preservando `"codegraph"` intacto e **sem nenhum token em texto puro** no JSON (lido de `CAIS_TOKEN_FILE` `0600` em `~/.config/core-zero/cais.token` ou `CAIS_API_TOKEN`).
- **Tools disponíveis (`16`):**
  - **7 de leitura (liberadas por padrão com `CAIS_MCP_READ_ONLY=true`):** `list_apps`, `get_app`, `get_deploy_logs`, `get_app_runtime_logs`, `list_databases`, `get_host_health`, `list_integrations`.
  - **9 de escrita/admin (bloqueadas localmente com JSON-RPC `-32003` em modo read-only):** `trigger_deploy`, `rollback_app`, `trigger_backup`, `upsert_app`, `set_app_env`, `create_database`, `connect_database`, `query_database`, `cais_api`.
- **Alerta crítico do PR #33:** `connect_database` executa `wire_to_app()` no CAIS e injeta `DATABASE_URL` com usuário `postgres` (superuser). O bridge bloqueia `connect_database` até mesmo quando `CAIS_MCP_READ_ONLY=false` (exige `CAIS_ALLOW_DANGEROUS_WIRE=true`), protegendo a Alternativa B e `FORCE RLS`.

---

## 4. Reutilização do PRUMO (`1.47.0`)

- Executável `/home/curto-circuito/.local/bin/prumo` (`@luanpdd/prumo@1.47.0`) reutilizado exclusivamente para **governança, gates, forensics e controle de custo**. O deploy e o transporte HTTP/MCP permanecem nos artefatos auditados CAIS (`cais-mcp-bridge.py`, `cais-client.py`, `validate.sh`).
