# 03 — Tarefas Pendentes para Conclusão (`INTEGRATION-RC-03`)

1. **Corrigir e executar suítes E2E pendentes na stack ativa (`:4122/:4123`):**
   - Reexecutar `reports/integration-03/scripts/e2e-07-dashboard-reports.mjs` (0 falhas, atualizar `redis.pid`).
   - Corrigir referência `vp` não definida na linha 65 de `reports/integration-03/scripts/e2e-01-cms.mjs` e executá-lo integralmente.
   - Executar `reports/integration-03/scripts/a11y-viewports.mjs` (10 viewports × 14 páginas Player/Backoffice).
2. **Executar os 3 testes live pendentes do Financial Core e suítes completas de código:**
   - `RUN_LIVE_FC_TESTS=1` em `apps/backoffice/tests/integration/financial-core-live.test.ts` contra `:18670`.
   - `pnpm typecheck`, `pnpm lint`, `pnpm test`, `pnpm audit --prod` (Backoffice) e `tsc --noEmit`, `npm run lint`, `npm run test`, `npm audit --omit=dev` (Player).
   - `go vet ./...` e `go test -race -count=1 ./...` na raiz e em `services/financial-core`.
3. **Validações integradas de segurança, privacidade, jogos, RLS e backup:**
   - CSP com nonce por requisição (0 violações, 0 erros JS), SSR sem bailout e bundle público sem código admin.
   - 15 demos autorizadas (0 iframes quebrados) e componentes bloqueados (PGSoft H5, Arcade Crash, 6 arcades).
   - Cadeia de auditoria (`valid:true`), criptografia MFA (`0` plaintext) e PostgreSQL `:15670` (12 FORCE RLS, 67 policies, backup/restore com `umask 077`).
4. **Performance mobile e acessibilidade:**
   - Medir LCP/CLS/TTFB/INP (mediana de 5 amostras em 390×844 4× CPU Fast 3G) e Lighthouse mobile em `/`, `/catalog`, `/login`.
5. **Supply chain e scanners locais:**
   - `gitleaks` (`9c7342fd..HEAD`), `syft`, `grype`, `trivy`, `osv-scanner`, `gosec`, `govulncheck`.
6. **Consolidação final e Review Hub `:4124`:**
   - Copiar mídia para `reports/integration-03/`, gerar relatórios `00..10`, `test-results.json`, `findings.json`, `sbom-syft.cdx.json`, `index.html` e `checksums.sha256` validado.
   - Subir Review Hub em `127.0.0.1:4124`, commitar em blocos <= 400 linhas e entregar veredito final `INTEGRATION-RC-03`.
