# Missão 11C — Simplificação Visual e Experiência Mobile First (Terminal 3)

**Worktree:** `core-zero-t03-unified-07c` · **Base:** `5979fc7` (`PR-T03-092`) · **Modo:** `LOCAL_ONLY = TRUE`, `REAL_MONEY_ENABLED = FALSE`.  
**Serviços preservados:** `:8180` (Financial Core endurecido), `:8181` (Simservice read-only), `:3402` (Player), `:3410` (Admin isolado).

## 1. Comparativo Mobile (`390x844`) — BEFORE vs AFTER

| Métrica | BEFORE | AFTER | Meta 11C |
|---|---:|---:|---|
| Altura do Hero (`home`) | `344 px` | `196 px` | `~196–220 px` |
| Posição vertical 1º card (`firstCardY`) | `774 px` | `474 px` | `<= 520 px` |
| Cards completos na 1ª dobra (`<= 844 px`) | `0` | `2` (`4` parciais) | `>= 2` |
| Dimensão card Home / Catálogo | `358×312 px` / `358×516 px` | `173×189 px` / `173×189 px` | 2 cols `>= 360px` |
| `stageY` — Roleta / Cilindros / Dado / Moeda | `3696 / 4045 / 3715 / 3657 px` | `175 / 175 / 175 / 175 px` | `< 250 px` |
| Controles principais (`main`) Home / Catálogo | `17 / 15` | `13 / 11` | Redução efetiva |
| Controles principais (`main`) Palcos (4 modelos) | `28 / 28 / 29 / 30` | `12 / 12 / 13 / 13` | `-16` a `-17` |

## 2. Lighthouse — BEFORE vs AFTER

| Rota | LCP Before → After | TBT Before → After | CLS Before → After | JS Inicial (`scriptBytes`) | Pixi/Three |
|---|---:|---:|---:|---:|---|
| `/` | `1203 → 1211 ms` | `31 → 30 ms` | `0 → 0` | `235.4 → 229.2 KB` | `false / false` |
| `/catalog` | `2555 → 1130 ms` | `39 → 30 ms` | `0.0051 → 0` | `223.9 → 229.2 KB` | `false / false` |
| `/simulation/roulette_eu` | `903 → 904 ms` | `834 → 686 ms` | `0.7832 → 0.0052` | `581.9 → 592.8 KB` | Lazy WebGL |
| `/simulation/slots_3x1` | `3472 → 904 ms` | `710 → 599 ms` | `0.7832 → 0` | `581.6 → 609.2 KB` | Lazy WebGL |
| `/simulation/dice` | `903 → 904 ms` | `72 → 30 ms` | `0.7832 → 0` | `265.7 → 276.5 KB` | `false / false` |
| `/simulation/coinflip` | `904 → 904 ms` | `35 → 29 ms` | `0.7832 → 0` | `265.7 → 276.5 KB` | `false / false` |
| `/login` | `2257 → 3456 ms` | `61 → 59 ms` | `0 → 0.0007` | `234.8 → 237.3 KB` | `false / false` |

**Nota técnica sobre `scriptBytes` e `/login` LCP:** `SimulationModelAnalytics` (`ReproducibleCharts` + `AdvancedStatCharts` + `DataTable`) e `EmeraldStateLab` foram isolados fora do JS inicial do palco (`next/dynamic` sob demanda); o pequeno acréscimo (~11 KB) em `/simulation/*` decorre do shell simplificado `playerMode` coexistindo temporariamente com o modo legado do estúdio em `/mobile-shell-preview/stage/[model]`. Em `/login`, fontes locais `LiberationSans` TTF (430 KB) elevam o download inicial sem `woff2` pré-instalado.

## 3. Fontes Locais e Auditoria de Referências (Licenças)
- **Fontes P09:** Família **Liberation Sans / Mono** (`/usr/share/fonts/truetype/liberation/`) copiada para `apps/player/src/app/fonts/` com licença `SIL-OFL-1.1` integral em `apps/player/src/app/fonts/LICENSE-SIL-OFL-1.1.txt`, servida exclusivamente via `next/font/local` (`font-src 'self'`).
- **Repositórios de referência (`LICENSE_BLOCKED`):** Reutilizada a auditoria do T4 (`core-zero-t04-player-mobile/docs/portfolio-10d1/01-repos-vendors-and-provenance-audit.md`) — `chayawolfe/sportsbook-casino-platform`, `swaga/Casino-scripts`, `Casino-Scripts-com/BrixCasino-Script` e `Baterka/CSGOHunt.com-Copy` permanecem sem licença (`license: null`), com zero código/assets copiados.

## 4. Verificações Executadas na 11C
- `pnpm lint`: 0 erros, 0 warnings.
- `pnpm typecheck`: 0 erros.
- `pnpm test` (Vitest): `25/25` arquivos (`90/90` testes) aprovados.
- `pnpm build`: compilação produção OK.
- Playwright (`--workers=1`): `20/20` testes aprovados (`simplification-11c`, `accessibility-axe`, `art-direction-08c`, `emerald-home-04a2`, `hardened-readonly-integration-08c1`, `isolation-06c`, `mobile-polish-integration-08c1`, `mobile-tablet-shell`, `unified-07c`).
- Semgrep offline (`13` regras em `305` arquivos): **0 findings**.
- Evidências: `56` screenshots BEFORE + `56` screenshots AFTER (`320x568`..`1920x1080`) e vídeo `docs/integration/evidence/11c/home-to-stage-11c.{webm,gif}`.

## 5. Preparação para Handoff do Terminal 4 (`10D.1`)
- `EmeraldModelCard` (`apps/player/src/components/catalog/EmeraldModelCard.tsx`) provê contrato reutilizável (`EmeraldCatalogCardItem`, `previewSlot?`) para futuros cards/previews do T4 sem cadastrar interfaces não entregues antes da integração.
- Arquivos em `apps/player/src/components/presentation-05d/models/*` permanecem intactos na 11C para evitar conflito com os renderizadores `10D`/`10D.1` do T4 (`HEAD = 2ba3ff4`).
