# 12 — Handoff Executivo para o Terminal C (`INTEGRATION-01`)

- **Estado do Terminal A:** `TERMINAL_A_STATUS = STANDBY_READY_FOR_INTEGRATION`
- **Release Candidate Congelada:** `SECURITY-RC-01` · `security/mission-01-critical-remediation` (`23cc72b9` / código `00865dcc`)
- **Branch Frontend Parceira:** `Cassino-frontend-02` (`fix/mission-frontend-02-consolidation @ f138538f`)

## 1. Ordem Segura para Executar `INTEGRATION-01`

1. **Criar nova branch limpa `integration/mission-01`** a partir de `origin/main @ c6b7db0b` (não trabalhar direto sobre `Cassino-security-01` nem fazer merge na `main`).
2. **Incorporar primeiro `SECURITY-RC-01`**, validando `sha256sum -c reports/security-remediation/terminal-a-01b/checksums.sha256` e ausência de `services/pgsoft-h5`.
3. **Mesclar manualmente `Cassino-frontend-02` (`f138538f`) sem `--ours`/`--theirs`:**
   - Resolver `apps/player/next.config.ts` exatamente conforme `05-next-config-resolution.md` (manter `baseCsp` sem `localhost` + `HSTS` do TA e `redirects()` + `rewrites()` do TB).
   - **Impedir regressão por ancestrais antigos:** garantir que não reapareçam `services/pgsoft-h5/**`, `/admin/page.tsx`, `/api/admin/risk/route.ts`, nem links PGSoft em `navigation.ts:85`.
4. **Aplicar os 4 patches obrigatórios do Terminal B** descritos em `02-required-frontend-patches.md` (`ImperialTigerOfficialGame.tsx`, `ObsidianBullOfficialGame.tsx`, `EmeraldStageWorkspace.tsx`, `PlayerRegisterForm.tsx` + `register-validation.ts`).
5. **Garantir simetria de cookies & invalidação de cache:** confirmar `logout/route.ts` repassando `req` em `clearPlayerSessionCookies` (`03-csrf-contract.md`) e invalidação de `["wallet"]` no logout/login (`06-balance-read-contract.md`).
6. **Rodar integralmente `10-post-integration-test-plan.md`** e somente então solicitar revisão final de segurança ao Terminal A (`standby`) antes de qualquer abertura de PR.

## 2. O Que O Terminal A Garante Neste Congelamento

- Zero código executável modificado após `00865dcc`; zero secrets em claro impressos ou commitados no working tree atual; todas as proteções de PostgreSQL/RLS, Financial Core, Backoffice MFA e Player CSRF/Mines validadas e prontas para integração controlada.
