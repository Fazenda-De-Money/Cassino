# 01 — Revisão Independente de Integração (`INTEGRATION-RC-01` → `0faae93a`)

## 1. Integridade da Entrega `INTEGRATION-RC-01`
- Diretório auditado: `/home/curto-circuito/Documentos/DEV/Cassino-integration-01/reports/integration-01`
- Comando executado: `sha256sum -c checksums.sha256` → **100% `SUCESSO`** (todos os manifestos, JSONs, prints e vídeos íntegros).
- `git status --porcelain` em `Cassino-integration-01`: limpo, `HEAD = f5c91e94637cdd6d29ff5966aaabcda9ed969ec4`.

## 2. Preservação dos Controles de `SECURITY-RC-01` na Integração
Verificação independente executada por subagente auditor (`f96e8ea7`) confirmou:
1. `services/pgsoft-h5` ausente da árvore e do runtime; `POST /api/pg/launch` retorna `410`; `/jogos/pg` exibe indisponibilidade sem `<iframe>`.
2. `apps/player/src/app/admin` e `apps/player/src/app/api/admin/risk` removidos (`404`).
3. Arcade Crash isolado (`crash_start`/`crash_settle` → `410`).
4. `apps/player/next.config.ts` preservou `baseCsp`, `arcadeHeaders` e `Strict-Transport-Security` em produção.
5. As 21 alterações do Terminal B em `apps/backoffice` restringiram-se a UI/marca (`components/auth-18c/*`, `globals.css`, `not-found.tsx`, páginas visuais), sem tocar autenticação, sessão, RBAC ou SQLite — corrigindo a omissão documental registrada como `INT-DOC-01`.

## 3. Ciclo de Auditoria Independente na `SECURITY-02` (`f96e8ea7`)
1. **Round 1 (sobre `f5c91e94`):** identificou riscos `HIGH` (teto de Maker-Checker em `ROLE_PERMISSION_UPDATE`, bypass de hierarquia e auto-revisão em `user_verifications`), riscos `MEDIUM` (e-mail completo em listagens/detalhes/rewards do Backoffice, ausência de `no-store`, `/api/services/health` & `/api/catalog` & `/api/fixtures` expondo loopback sem auth, ausência de `["history"]` em `resetIdentitySession`, simetria de `clearPlayerSessionCookies(denied, req)`, previews em produção) e lacunas de supply chain (`pnpm-lock.yaml` ignorado, `rotate-passwords` opcional para `cz_fc_monitor`).
2. **Round 2 (sobre `6f174a20`):** confirmou fechamento dos itens `HIGH`, `1eabb16d` e lockfile, mas reprovou (`FAIL`) 3 lacunas `MEDIUM` residuais (`rewards-service.ts:24` sem máscara, URLs internas nos erros de `sim-report-client.ts:313,350` e `game-engine-client.ts:86`, e ausência de `no-store` em rotas restantes).
3. **Round 2B (sobre `0faae93a`):** **PASS**. Confirmou fechamento das 3 lacunas `MEDIUM` sem regressão nem alteração em UI/a11y/catálogo do Terminal B, registrando nota `LOW` não bloqueante sobre mensagens `:8081`/`:8181` em rotas autenticadas (`sim-report-client.ts:60,114,281,389`).

## 4. Correção `INT-DOC-01`
Fica formalmente registrado no handoff (`18-handoff-terminal-c.md`) que o Terminal B alterou 21 arquivos de UI/marca em `apps/backoffice`, e nenhum arquivo de API, autenticação, autorização, banco de dados ou Financial Core BFF.
