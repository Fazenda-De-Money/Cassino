# 14 — Handoff para Terminal B (Integração Frontend / Assets / UX)

- **Escopo respeitado:** nenhum arquivo das worktrees `Cassino-design-lab`, `core-zero-t05-game-lab`, `Cassino/` ou PostgreSQL `:5438` foi alterado. Identidade visual, tokens editoriais, fontes e home foram integralmente preservados.

## 1. Alterações Funcionais que Impactam Fluxos do Frontend (`apps/player` e `apps/backoffice`)

| Rota / Componente | Comportamento Atual Após Remediação | O que o Terminal B deve manter / saber |
|---|---|---|
| `/admin` e `/api/admin/risk` no `apps/player` | **Removidos (`HTTP 404`)** | Gestão administrativa pertence exclusivamente ao aplicativo separado `apps/backoffice`. Não recriar links `/admin` nem hints de PIN no Player. |
| `/jogos/pg` e `/api/pg/launch` | **Desativados (`410 Gone` na API + card de indisponibilidade na UI)** e removidos do menu (`navigation.ts`) | Manter jogos PG Soft indisponíveis até decisão formal do proprietário. |
| `/api/play/arcade` (`crash_start` / `crash_cashout`) e `CrashVisualDemo` | **Isolados (`HTTP 410 ARCADE_CRASH_ISOLATED`)** | UI do Crash exibe banner de isolamento direcionando para `Aviador`; não restaurar `crashPointX100` nem liquidação calculada no cliente. |
| `/api/play/arcade`, `/api/play/round`, `/api/stake-rgs/*`, `/api/simulations/*`, `/api/poc-13d1/*`, `/api/game-lab-13d2/*` | **Exigem sessão autenticada de Player + cabeçalho/verificação `Origin` same-origin (`401`/`403` sem auth/Origin)** | Qualquer nova chamada `fetch` client-side para essas rotas deve ser feita via sessão autenticada e no mesmo origin do Player. |
| `apps/player/next.config.ts` CSP | `frame-src 'self'` (removido `http://localhost`) + HSTS em `production` | Sem impacto na Galeria Editorial; testes locais em iframe devem usar same-origin (`DESIGN_LAB=1` apenas em dev). |
| `apps/backoffice` (`zod@^4.6.7`, senha `12+`, `GET /api/health`) | Cadastro/reset/PAM exigem `>= 12` caracteres com minúscula, maiúscula, número e símbolo | Garantir mensagens de formulário alinhadas ao novo requisito de complexidade nas telas `/login` e `/recover`. |

## 2. Checklist Pré-Merge Recomendado para Integração

1. Reauditar `security/mission-01-critical-remediation` via revisão independente antes de mergear em `main`.
2. Manter regras `.semgrep/core-zero-rules.yml` ativas em CI para impedir regressão de `isinfluencer`, `/api/admin/risk` e `crashPointX100`.
3. Se for aprovada remoção definitiva de `services/pgsoft-h5`, executar em commit próprio após revisão legal/técnica.
