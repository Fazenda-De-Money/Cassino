# 02 — Quarentena do Serviço `services/pgsoft-h5` (Onda 0B)

- **Commit:** `c9384c0d`
- **Achados endereçados:** `AUDIT-A-CRIT-001`, `AUDIT-A-CRIT-002`, `AUDIT-A-CRIT-003`, `AUDIT-A-CRIT-009` (status: `CONTAINED`) e `AUDIT-A-NT-008` (`CONTAINED`).

## 1. Inventário de Acoplamento e Superfície Desativada

| Arquivo | Ação Aplicada | Evidência |
|---|---|---|
| `apps/player/src/app/api/pg/launch/route.ts` | Substituído por `410 Gone` (`PGSOFT_SERVICE_QUARANTINED`), removido `visitante-pgsoft` e URLs/segredos fallback | Retorna `HTTP 410` em teste HTTP ao vivo |
| `apps/player/src/components/pgsoft/PgSoftGameFrame.tsx` | Removido fetch para `/api/pg/launch` e `iframe`; exibe aviso estático de indisponibilidade | Sem chamadas de rede |
| `apps/player/src/app/jogos/pg/page.tsx` | Exibe painel de quarentena em homologação privada | Rota segura sem embed externo |
| `apps/player/src/config/navigation.ts` | Removido item `id: "pgsoft"` da barra e grupos de navegação | Fora do menu ativo |
| `services/pgsoft-h5/src/index.ts` & `indexprod.ts` | Fail-closed no boot (`process.exit(1)` / `throw`) | Impossível iniciar runtime acidentalmente |
| `services/pgsoft-h5/package.json` | Bloqueados scripts `start`/`dev`/`build` com erro explícito + marcação `QUARANTINE.md` | Sem dependências adicionadas nem execução |
| `.dockerignore` | Adicionado `services/pgsoft-h5/` | Excluído de contexto Docker e builds |

## 2. Decisão de Preservação e Risco Residual

- O código de terceiros e bundles estáticos permanecem somente em disco para preservação forense/histórica (`QUARANTINE.md`), **nunca** executados nem incluídos no build.
- Os jogos originais em Go (`roulette_eu`, `slots_3x1`, `dice`, `coinflip`, `plinko`, `limbo`) e jogos Arcade ativos (`mines`, `wheel`, `jackpot`, etc.) não dependem do `services/pgsoft-h5`.
- **Risco residual:** os arquivos de código/assets em quarentena e o histórico Git só devem ser purgados em janela autorizada de remoção definitiva e revisão legal/licenciamento.
