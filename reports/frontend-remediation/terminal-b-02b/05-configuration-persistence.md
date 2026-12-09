# 05 — Persistência de Configurações & Alinhamento Carteira `FINANCIAL_CORE_PG`

## 1. Origem de Persistência por Configuração (`apps/player`)

| Item / Tela | Onde Persiste Hoje | Real ou Local? | Lacuna / Ação Recomendada |
|---|---|---|---|
| Nome de exibição, fuso horário, região (`ProfileSection`) | SQLite PAM (`PATCH /api/pam/profile`) | **Persistência Real (PAM)** | Nenhuma |
| Idioma (`PreferencesSection` & `ProfileSection`) | SQLite PAM (`PATCH /api/pam/profile`) + Zustand (`ui-store`) | **Persistência Real (PAM + Local)** | Validado com `reload()` |
| MFA TOTP, senha, revogação de sessões (`SecuritySection`) | SQLite PAM (`/api/pam/mfa/*`, `/api/pam/sessions/*`) | **Persistência Real (PAM)** | Ajustar regra cliente de senha para 12 chars NIST na `INTEGRATION-01` (`Grupo 04`) |
| Alertas de anomalia / marketing / analytics (`Privacy`) | SQLite PAM (`PATCH /api/pam/privacy`) | **Persistência Real (PAM)** | Nenhuma |
| Tema visual, estilo de avatar, qualidade gráfica, movimento reduzido, áudio/volume, favoritos e recentes | `localStorage` (`ui-store`) | **Local no Navegador (`FRONTEND_ONLY`)** | Marcado na UI com badge `Local (navegador)` |
| Abertura de chamado / chat (`SupportSection`) | Inexistente (FAQ + autoatendimento apenas) | **Funcionalidade Ausente (`BACKEND_MISSING`)** | Aviso honesto exibido na UI |
| Depósito (`DepositPanel` / `/wallet/deposit`) | Sem endpoint (botão final desabilitado) | **Somente UI (`FRONTEND_ONLY`)** | Proibido implementar depósito real (`REAL_MONEY_ENABLED = FALSE`) |

## 2. Alinhamento da Carteira ao Contrato `FINANCIAL_CORE_PG` (`SECURITY-RC-01/06-balance-read-contract.md`)

`WalletHeader` (`apps/player/src/components/layout/canonical/WalletHeader.tsx` + `wallet.ts`) consome exclusivamente `GET /api/wallet` (verificados os 6 casos visuais em `/design-lab/carteira` e `WALLET_UNAVAILABLE` ao vivo sem falso `R$ 0,00`). Contudo, existem **4 fontes ativas** que devem ser rigorosamente isoladas ou migradas em `INTEGRATION-01`:

| Componente Frontend / Store | Fonte Atual | Tipo no Contrato TA | Risco / Ação em `INTEGRATION-01` |
|---|---|---|---|
| `WalletHeader.tsx` + `wallet/page.tsx` (`["wallet"]`) | `GET /api/wallet` -> PAM -> Financial Core (`FCRED`) | **`FINANCIAL_CORE_PG` (ÚNICA AUTORIZADA)** | Manter `sanitizeUpstreamWalletDetail` do TB + adicionar **invalidação obrigatória de `["wallet"]` no login, logout e refresh** em `session-query.ts` / `logout` (evitar saldo stale cross-session). |
| `SessionBankroll` (`sessionStorage`, jogos `ImperialTiger`, `ObsidianBull`) | `session-bankroll.ts` no navegador | **`DEMO_CLIENT_UNTRUSTED`** | Manter estritamente visual local em demos; **nunca** promover ao contrato autoritativo (`assertAuthoritativeBalanceSource` lança erro no TA). |
| `EmeraldStageWorkspace` (`useState` client-side) | Saldo local React nas simulações `/simulation/*` | **`DEMO_CLIENT_UNTRUSTED`** | Efêmero por rodada simulada; claramente identificado como demonstrativo. |
| `ArcadeGameFrame` + `stake-rgs-engine.ts` | RAM do processo Next.js (10.000 unidades) | **`STAKE_RGS_MEMORY_EPHEMERAL`** | No TA passou a exigir sessão + `ownerScope`; não confundir com saldo `FCRED` do `WalletHeader`. |
| `/backoffice/wallets` (Backoffice) | SQLite PAM `virtual_wallets` (`VCR`) | **`PAM_SQLITE_VIRTUAL_VCR` (ISOLADA)** | Manter rotulada como `VCR (PAM)` separada de `FCRED (Financial Core)` até unificação futura. |
