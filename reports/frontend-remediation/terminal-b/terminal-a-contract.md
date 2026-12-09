# Contrato de Integração & Limites — Terminal B ↔ Terminal A

**Branch Terminal B:** `fix/mission-frontend-02-consolidation` (`Cassino-frontend-02`)
**Branch Terminal A:** `security/mission-01-critical-remediation` (`Cassino-security-01`)

## 1. Arquivos Exclusivos do Terminal A (Intocados pelo Terminal B)

- `.dockerignore`, `.gitignore`
- `apps/backoffice/Dockerfile`
- `apps/backoffice/src/app/api/health/**`
- `apps/backoffice/src/app/api/v1/{auth/register,auth/password-reset/confirm,pam/password}/route.ts`
- `apps/backoffice/src/db/seed*.ts`
- `apps/backoffice/src/lib/security/{argon2,csrf,jwt,lab-totp-seed}.ts`
- `apps/backoffice/src/lib/services/auth/password-reset-service.ts`
- `apps/player/src/app/admin/page.tsx`
- `apps/player/src/app/api/{admin/risk,game-lab-13d2/**,pg/launch,play/arcade,play/round,poc-13d1/**,simulations/**,stake-rgs/**}`
- `apps/player/src/app/jogos/pg/page.tsx`
- `apps/player/src/components/pgsoft/PgSoftGameFrame.tsx`
- `apps/player/src/components/portfolio-10d1/demos/CrashVisualDemo.tsx`
- `apps/player/src/config/navigation.ts`
- `apps/player/src/lib/server/{admin-risk-store,arcade-round-engine,auth-session,config,stake-rgs-engine}.ts`
- `apps/player/tests/unit/consumer-sdk-t2-parity-06d.test.ts`
- `services/**`

## 2. Interfaces / Contratos Compartilhados

| Interface / Rota | Responsável Dados/Auth | Contrato Esperado pelo Frontend (Terminal B) |
|---|---|---|
| `GET /api/auth/me` & `GET /api/v1/auth/me` | Terminal A (PAM + BFF) | `parseAuthSessionPayload()` normaliza `{ authenticated, actor }` e `ShellSessionActor`; BFF não deve vazar `:3000` nem segredos. |
| `PATCH /api/pam/profile` -> `PATCH /api/v1/pam/profile` | Terminal A (PAM) | Aceita payload parcial `{ locale: "pt-BR" \| "en-US" }` além de `displayName`, `timezone`, `regionCode`. |
| `GET /api/wallet` -> Financial Core | Terminal A (BFF + Go) | Em erro upstream, `wallet-service.ts` sanitiza detalhes internos; `WalletHeader` exibe `Indisponível` (sem fallback `R$ 0,00`). |
| `apps/player/src/components/layout/shell-contracts.ts` | Compartilhado | Mantém `\| "/jogos/pg"` em `ShellNavHref` temporariamente até o Terminal A remover `/jogos/pg` de `src/config/navigation.ts`. |
| `CrashVisualDemo.tsx` | Terminal A | Usa `<PortfolioGameShell>` já corrigido pelo Terminal B; quando `backHref` é omitido herda `useGameReturnHref()`, caso passe `backHref="/catalog"` respeita a propriedade. |

## 3. Pontos de Fusão no PR Conjunto

1. Mesclar primeiro `security/mission-01-critical-remediation` (ou fazer rebase de `fix/mission-frontend-02-consolidation` após o merge do Terminal A).
2. Confirmar que `ShellA` / `nav.ts` não exibem links para `/admin`, `/jogos/pg` ou `/mobile-shell-preview`.
3. Remover `| "/jogos/pg"` de `shell-contracts.ts` se `src/config/navigation.ts` já tiver sido atualizado pelo Terminal A.
