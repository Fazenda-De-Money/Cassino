# Comparação de Performance 06B vs 07A (`apps/backoffice`)

Data: 2026-12-03
Ambiente ao vivo: Back-office em `http://127.0.0.1:3000` (PID `320796`) integrado ao Financial Core em `http://127.0.0.1:8080` (`postgres=up`, `redis=up`).

| Métrica | Missão 06B (Core `:8080` offline) | Missão 07A (Core `:8080` ONLINE HS256) | Observação |
| --- | --- | --- | --- |
| `.next/static/chunks` | `817.097` bytes | `819.864` bytes | `+2.767` bytes (`+0,34%`) |
| `next-server` RSS (pós-reqs) | `161.708` KB | `191.452` KB | `+29.744` KB (pool + rotas ativas `:8080`) |
| `GET /api/v1/admin/dashboard` | `11,52ms` | `8,72ms` | 4 probes locais + SQLite em 1 roundtrip |
| `GET /api/v1/admin/services/health` | `6,99ms` | `7,88ms` | Inclui probes `:8080` + `:8081`/`:8082` |
| `GET /api/v1/admin/wallets` | `6,05ms` (fail-fast offline) | `18,60ms` | Enriquecimento vivo via HS256 com concorrência `4` |
| `GET /api/v1/admin/reconciliation` | `6,08ms` | `13,90ms` | Inclui `GET /v1/reconciliations` real (`LIVE_FINANCIAL_CORE`) |
| `GET /api/v1/pam/wallet` (BOLA `403`) | Não medido separadamente | `6,47ms` | Bloqueado no guard antes de chamar `:8080` |
| `GET /api/v1/pam/wallet` (real `:8080`) | `MISCONFIGURED` sem key | `22,84ms` (`LIVE_FINANCIAL_CORE`) | HS256 emitido + resposta real `:8080` |
| Consulta direta `/owners/system:house/wallet` | N/A offline | `9,65ms` | JWT HS256 `admin` + trilha auditável |
| Falha `404` tx inexistente no Core | N/A offline | `8,00ms` | Sem bloqueio nem retry indevido em `404` |
