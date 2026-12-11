# 02 — Migração Auditada de Referências da Marca

## Classificação
1. **Identidade comercial ativa (migrada para `BRAND.*` / `NobreBet`):**
   - `apps/player/src/config/brand.ts`, `apps/backoffice/src/config/brand.ts`, `layout.tsx` (ambos os apps), `ShellA.tsx`, `ScreensA.tsx`, `design-lab/shared/ui.tsx`, `MobileHeader.tsx`, `MobileDrawer.tsx`, `PlayerAuthEngine.tsx`, `AdminAuthEngine.tsx`, `AppShell.tsx`, `AccountOverviewView.tsx`, `PrivacySection.tsx`, `SupportSection.tsx`, `notifications.ts`, `navigation.ts`, `recover/page.tsx`, `not-found.tsx`, `demos/[demo]/page.tsx`, `auth-preview/page.tsx` e protótipos `design-lab/{b,c}`.
   - SMTP local (`smtp-client.ts`, `password-reset-service.ts`): `no-reply@nobrebet.local` e `From: NobreBet Local <no-reply@nobrebet.local>`.
2. **Identificadores técnicos preservados (compatibilidade):**
   - `CORE_ZERO`, `/jogos/aviador-esmeralda` (mantido em rotas, `AUTHORIZED_DEMO_ROUTES`, favoritos, recentes e testes sem quebra de persistência), cookies `cz_player_*`/`cz_admin_*`, variáveis `IGC_*`.
3. **Blocklists de senha (segurança):**
   - `esmeraldabet` mantido na blocklist e `nobrebet`/`nobre` adicionados em `register-validation.ts` e `password-blocklist.ts`.
4. **Relatórios históricos:**
   - Nenhum relatório de missões anteriores em `reports/` foi alterado.
