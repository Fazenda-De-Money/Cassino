# Classificação do Catálogo no Backoffice (`TB-CRIT-005`, `TB-HIGH-004`)

## Alterações (`Commits 7a9eedd4` e `c7be81c6`)

Atualizada `apps/backoffice/src/app/backoffice/catalog/page.tsx` para refletir integralmente os títulos existentes do ecossistema, em modo estritamente `READ_ONLY` (sem ajuste secreto de RTP, RNG ou margens):

- **`AVAILABLE_DEMO` (15 títulos autorizados):**
  - Originais/Guardiões: `touro-obsidiana` (`/demos/obsidian-bull`), `tigre-imperial` (`/demos/imperial-tiger`), `lebre-de-jade` (`/demos/jade-hare`), `guardiao-lynx` (`/demos/guardian-lynx`), `coelho-lunar` (`/demos/lunar-rabbit`)
  - Game Engine Crash: `aviador-esmeralda` (`/jogos/aviador-esmeralda`)
  - Simulação Offline `CATALOG_V1`: `coinflip`, `dice`, `roulette_eu`, `slots_3x1`, `plinko`, `limbo` (`/simulation/*`)
  - Portfólio Visual Local: `mines`, `wheel`, `jackpot` (`/demos/*`)
- **`INCOMPLETE` (1 grupo):**
  - `arcade-h5` (`/jogos/arcade/*`) — artefatos estáticos excluídos do Git por `.gitignore` (`apps/player/public/arcade/` ausente neste clone).
- **`SECURITY_BLOCKED` + `LICENSE_BLOCKED` (1 grupo quarentenado):**
  - `pgsoft-h5` (`/jogos/pg`) — bloqueado em quarentena pelo Terminal A e pendente de validação de licenciamento.

Nota: durante o primeiro teste real Playwright, detectou-se que a tabela havia listado `/jogos/touro-obsidiana` e `/jogos/tigre-imperial`; corrigido imediatamente no commit `c7be81c6` para `/demos/obsidian-bull` e `/demos/imperial-tiger`.
