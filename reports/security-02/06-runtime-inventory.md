# 06 — Inventário de Runtime, Portas Locais e Servidores Ativos

Inventário verificado no host Linux em loopback (`127.0.0.1`) após encerramento e limpeza completa da stack descartável `:19*` da `SECURITY-02`.

## 1. Listeners Ativos Pré-Existentes (Preservados Intactos)

| Porta | PID | Processo / Diretório | Worktree / Branch | Estado e Recomendação |
| --- | --- | --- | --- | --- |
| `127.0.0.1:3700` | `80483` | `next-server (v16.5.1)` (`DESIGN_LAB=1`) em `Cassino-design-lab/apps/player` | `Cassino-design-lab` (`feat/identidade-logo-preloader @ 5233279e`, uptime ~7h) | **LEGACY_SERVER_REPORTED**: servidor legado de laboratório visual. Não encerrado unilateralmente para respeitar governança; procedimento seguro pronto abaixo aguardando autorização do proprietário. |
| `127.0.0.1:43789` *(observado antes em check de sockets)* / Postgres PID `199877` | `199877` | `postgres -D /tmp/core-zero-env-1335793682/pgdata` | Processo órfão de testes `Cassino-security-01` (uptime ~4h30m) | Não encerrado nesta fase; sugerido encerramento limpo junto ao `:3700` se o dono confirmar ausência de uso. |
| `127.0.0.1:5438` | `1273` | PostgreSQL 17.12 em `core-zero-t01-nextgen/.runtime-nextgen/pgdata-15a1/pgdata` | Instância compartilhada T1 | **PRESERVADO INTACTO** (não alterado nesta missão). |
| `127.0.0.1:5432` / `127.0.0.1:6379` | `24616` / `24004` | PostgreSQL (`/tmp/cz-fc-rt/pgdata`) + Redis | Serviços base locais antigos | **PRESERVADO INTACTO**. |
| `127.0.0.1:3522`, `:3523`, `:3524` | `129498`, `133685`, `213925` | Player (`next-server`), Backoffice (`next-server`), `node /tmp/f02b-review-server.mjs` | `Cassino-frontend-02` (`e1347134`, Terminal B) | **PRESERVADO INTACTO** (servidores do Terminal B). |
| `127.0.0.1:3622`, `:3623`, `:3624` | `324607`, `306584`, `348474` | Player (`next-server`), Backoffice (`next-server`), `python3 -m http.server` (`reports/integration-01`) | `Cassino-integration-01` (`f5c91e94`, Terminal C) | **PRESERVADO INTACTO** (servidores do Terminal C). |
| `127.0.0.1:18540`, `:18541`, `:18542`, `:16540` (+ PG `:15540`) | `306533`, `306581`, `306582`, `306532`, `306525` | `core-zero`, `game-engine-server`, `sim-report-server`, Redis, PostgreSQL | `.cassino-integration-01-stack` (Terminal C) | **PRESERVADO INTACTO**. |

## 2. Worktrees Git Mapeados
- `/home/curto-circuito/Documentos/DEV/Cassino`: `309a0ecb`
- `/home/curto-circuito/Documentos/DEV/Cassino-security-01`: `b66d913a` (intacto)
- `/home/curto-circuito/Documentos/DEV/Cassino-frontend-02`: `e1347134` (intacto)
- `/home/curto-circuito/Documentos/DEV/Cassino-integration-01`: `f5c91e94` (intacto)
- `/home/curto-circuito/Documentos/DEV/Cassino-design-lab`: `5233279e` (legado `DESIGN_LAB=1` na `:3700`)
- `/home/curto-circuito/Documentos/DEV/Cassino-security-02`: `0faae93a` (branch desta missão)

## 3. Procedimento Seguro para Encerramento de `:3700` (Aguardando Autorização)
```bash
# Confirmar processo antes de encerrar:
ps -fp 80483 80482
# Encerramento gracioso restrito ao PID do design-lab:
kill -TERM 80483
# Verificar fechamento da porta 3700:
ss -tlnp | grep ':3700'
```
Todos os serviços temporários criados pela `SECURITY-02` nas portas `:19080`, `:19081`, `:19181`, `:19300`, `:19302`, `:19379`, `:19438` e `:19439` foram encerrados com prova final `ZERO_19XXX_PORTS_OPEN`.
