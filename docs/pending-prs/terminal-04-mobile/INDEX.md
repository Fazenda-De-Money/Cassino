# Índice de Futuras PRs — Terminal 4 Mobile AppShell (`CORE_ZERO` — Missão 04B)

- **Política Permanente:** `LOCAL_ONLY = TRUE` | `REMOTE_PUBLICATION_ALLOWED = FALSE` | `REMOTE_DEPLOYMENT_ALLOWED = FALSE` | `REAL_MONEY_ENABLED = FALSE`
- **Repositório:** `core-zero` (`apps/player`)
- **SHA-base autorizado (comum ao Terminal 3):** `2d380ba018389da22318b788f0a2bb31f9191c3c` (`2d380ba`)
- **Worktree exclusivo:** `/home/curto-circuito/Documentos/DEV/core-zero-t04-player-mobile`
- **Bundle local versionado:**
  - Missão `04B`: `/home/curto-circuito/Documentos/DEV/core-zero-t04-payments/.local-recovery/terminal-04/core-zero-t04-mission04b.bundle`
  - Correção Visual `04B.1`: `/home/curto-circuito/Documentos/DEV/core-zero-t04-payments/.local-recovery/terminal-04/core-zero-t04-mission04b1.bundle`
  - Missão `04B.2`: `/home/curto-circuito/Documentos/DEV/core-zero-t04-payments/.local-recovery/terminal-04/core-zero-t04-mission04b2.bundle`
  - Missão `05D`: `/home/curto-circuito/Documentos/DEV/core-zero-t04-payments/.local-recovery/terminal-04/core-zero-t04-mission05d.bundle`

## Ordem Futura de Integração (`PR-T04-046` a `PR-T04-063`)

| Ordem | Identificador | Branch da Implementação | Branch Base (SHA) | SHA Final | Commits | Status Local |
| --- | --- | --- | --- | --- | --- | --- |
| 46 | [`PR-T04-046`](./PR-T04-046.md) | `feat/t04-46-mobile-safe-area-and-contracts` | `2d380ba` (`2d380ba`) | `7a8fc46` | 1 | `pronta_para_integracao_t3_local_only` |
| 47 | [`PR-T04-047`](./PR-T04-047.md) | `feat/t04-47-hamburger-button` | `feat/t04-46-mobile-safe-area-and-contracts` (`7a8fc46`) | `3db55eb` | 1 | `pronta_para_integracao_t3_local_only` |
| 48 | [`PR-T04-048`](./PR-T04-048.md) | `feat/t04-48-mobile-header` | `feat/t04-47-hamburger-button` (`3db55eb`) | `0cf59dd` | 1 | `pronta_para_integracao_t3_local_only` |
| 49 | [`PR-T04-049`](./PR-T04-049.md) | `feat/t04-49-mobile-drawer` | `feat/t04-48-mobile-header` (`0cf59dd`) | `11a2008` | 1 | `pronta_para_integracao_t3_local_only` |
| 50 | [`PR-T04-050`](./PR-T04-050.md) | `feat/t04-50-generic-filter-sheet-and-barrel` | `feat/t04-49-mobile-drawer` (`11a2008`) | `224cab9` | 1 | `pronta_para_integracao_t3_local_only` |
| 51 | [`PR-T04-051`](./PR-T04-051.md) | `feat/t04-51-mobile-shell-preview-harness` | `feat/t04-50-generic-filter-sheet-and-barrel` (`224cab9`) | `4a6da73` | 1 | `pronta_para_integracao_t3_local_only` |
| 52 | [`PR-T04-052`](./PR-T04-052.md) | `feat/t04-52-mobile-accessibility-and-responsive-tests` | `feat/t04-51-mobile-shell-preview-harness` (`4a6da73`) | `7e977bf` | 1 | `pronta_para_integracao_t3_local_only` |
| 53 | [`PR-T04-053`](./PR-T04-053.md) | `feat/t04-53-integration-handoff-and-pending-prs-04b` | `feat/t04-52-mobile-accessibility-and-responsive-tests` (`7e977bf`) | `1110ece` | 3 | `pronta_para_integracao_t3_local_only` |
| 54 | [`PR-T04-054`](./PR-T04-054.md) | `feat/t04-54-mobile-art-direction-assets-and-shared-base` | `feat/t04-53-integration-handoff-and-pending-prs-04b` (`1110ece`) | `af4e83a` | 3 | `aguardando_aprovacao_visual_local_only` |
| 55 | [`PR-T04-055`](./PR-T04-055.md) | `feat/t04-55-mobile-proposal-a-esmeralda-classica` | `feat/t04-54-mobile-art-direction-assets-and-shared-base` (`af4e83a`) | `95907bd` | 1 | `aguardando_aprovacao_visual_local_only` |
| 56 | [`PR-T04-056`](./PR-T04-056.md) | `feat/t04-56-mobile-proposal-b-atelier-obsidiana-ouro` | `feat/t04-55-mobile-proposal-a-esmeralda-classica` (`95907bd`) | `f630708` | 1 | `aguardando_aprovacao_visual_local_only` |
| 57 | [`PR-T04-057`](./PR-T04-057.md) | `feat/t04-57-mobile-proposal-c-arena-cobalto-coral` | `feat/t04-56-mobile-proposal-b-atelier-obsidiana-ouro` (`f630708`) | `8c06de6` | 1 | `aguardando_aprovacao_visual_local_only` |
| 58 | [`PR-T04-058`](./PR-T04-058.md) | `feat/t04-58-mobile-art-direction-captures-audit-and-coordination` | `feat/t04-57-mobile-proposal-c-arena-cobalto-coral` (`8c06de6`) | `b4740d3` | 4 | `concluida_04b1_local_only` |
| 59 | [`PR-T04-059`](./PR-T04-059.md) | `feat/t04-59-emerald-mobile-assets-and-tokens` | `feat/t04-58-mobile-art-direction-captures-audit-and-coordination` (`b4740d3`) | `3c83938` | 1 | `pronta_para_integracao_t3_local_only` |
| 60 | [`PR-T04-060`](./PR-T04-060.md) | `feat/t04-60-emerald-mobile-header-drawer-sheet` | `feat/t04-59-emerald-mobile-assets-and-tokens` (`3c83938`) | `4c83873` | 1 | `pronta_para_integracao_t3_local_only` |
| 61 | [`PR-T04-061`](./PR-T04-061.md) | `feat/t04-61-emerald-mobile-hero-categories-showcase` | `feat/t04-60-emerald-mobile-header-drawer-sheet` (`4c83873`) | `650d1f9` | 2 | `pronta_para_integracao_t3_local_only` |
| 62 | [`PR-T04-062`](./PR-T04-062.md) | `feat/t04-62-emerald-mobile-preview-and-tests` | `feat/t04-61-emerald-mobile-hero-categories-showcase` (`650d1f9`) | `a69ec9b` | 3 | `pronta_para_integracao_t3_local_only` |
| 63 | [`PR-T04-063`](./PR-T04-063.md) | `feat/t04-63-emerald-mobile-screenshots-handoff-and-prs` | `feat/t04-62-emerald-mobile-preview-and-tests` (`a69ec9b`) | `1279bf2` | 2 | `pronta_para_integracao_t3_local_only` |
| 64 | [`PR-T04-064`](./PR-T04-064.md) | `feat/t04-64-motion-system-tokens` | `feat/t04-63-emerald-mobile-screenshots-handoff-and-prs` (`1279bf2`) | `e76cee5` | 1 | `pronta_para_integracao_t3_local_only` |
| 65 | [`PR-T04-065`](./PR-T04-065.md) | `feat/t04-65-eventbook-fixtures-and-presentation-infra` | `feat/t04-64-motion-system-tokens` (`e76cee5`) | `57dc6e8` | 3 | `pronta_para_integracao_t3_local_only` |
| 66 | [`PR-T04-066`](./PR-T04-066.md) | `feat/t04-66-demonstrative-renderer-controller-and-stage` | `feat/t04-65-eventbook-fixtures-and-presentation-infra` (`57dc6e8`) | `533acd0` | 2 | `pronta_para_integracao_t3_local_only` |
| 67 | [`PR-T04-067`](./PR-T04-067.md) | `feat/t04-67-roulette-visual-demo` | `feat/t04-66-demonstrative-renderer-controller-and-stage` (`533acd0`) | `205ceaa` | 2 | `pronta_para_integracao_t3_local_only` |
| 68 | [`PR-T04-068`](./PR-T04-068.md) | `feat/t04-68-slots-visual-demo` | `feat/t04-67-roulette-visual-demo` (`205ceaa`) | `e2f9bd0` | 2 | `pronta_para_integracao_t3_local_only` |
| 69 | [`PR-T04-069`](./PR-T04-069.md) | `feat/t04-69-dice-visual-demo` | `feat/t04-68-slots-visual-demo` (`e2f9bd0`) | `eee18a8` | 1 | `pronta_para_integracao_t3_local_only` |
| 70 | [`PR-T04-070`](./PR-T04-070.md) | `feat/t04-70-coinflip-visual-demo` | `feat/t04-69-dice-visual-demo` (`eee18a8`) | `e94a146` | 1 | `pronta_para_integracao_t3_local_only` |
| 71 | [`PR-T04-071`](./PR-T04-071.md) | `feat/t04-71-educational-parameter-panel` | `feat/t04-70-coinflip-visual-demo` (`e94a146`) | `84d138c` | 1 | `pronta_para_integracao_t3_local_only` |
| 72 | [`PR-T04-072`](./PR-T04-072.md) | `feat/t04-72-replay-timeline-and-math-explanation` | `feat/t04-71-educational-parameter-panel` (`84d138c`) | `bd81ae0` | 1 | `pronta_para_integracao_t3_local_only` |
| 73 | [`PR-T04-073`](./PR-T04-073.md) | `feat/t04-73-responsive-stage-routes-and-mobile-adaptation` | `feat/t04-72-replay-timeline-and-math-explanation` (`bd81ae0`) | `adcc1a9` | 2 | `pronta_para_integracao_t3_local_only` |
| 74 | [`PR-T04-074`](./PR-T04-074.md) | `feat/t04-74-accessibility-and-state-recovery-hardening` | `feat/t04-73-responsive-stage-routes-and-mobile-adaptation` (`adcc1a9`) | `87ef28a` | 1 | `pronta_para_integracao_t3_local_only` |
| 75 | [`PR-T04-075`](./PR-T04-075.md) | `feat/t04-75-tests-metrics-visual-deliverables-and-prs` | `feat/t04-74-accessibility-and-state-recovery-hardening` (`87ef28a`) | `0097a958` | 8 | `pronta_para_integracao_t3_local_only` |
| 76 | [`PR-T04-076`](./PR-T04-076.md) | `feat/t04-76-consumer-sdk-audit-and-contract-bridge` | `feat/t04-75-tests-metrics-visual-deliverables-and-prs` (`0097a958`) | `2fd3a9f` | 2 | `pronta_para_integracao_t3_local_only` |
| 77 | [`PR-T04-077`](./PR-T04-077.md) | `feat/t04-77-canonical-consumer-runtime-and-controller-migration` | `feat/t04-76-consumer-sdk-audit-and-contract-bridge` (`2fd3a9f`) | `000c45c` | 3 | `pronta_para_integracao_t3_local_only` |
| 78 | [`PR-T04-078`](./PR-T04-078.md) | `feat/t04-78-stage-renderer-adapters` | `feat/t04-77-canonical-consumer-runtime-and-controller-migration` (`000c45c`) | `e629328` | 1 | `pronta_para_integracao_t3_local_only` |
| 79 | [`PR-T04-079`](./PR-T04-079.md) | `feat/t04-79-roulette-performance-and-visual-refinement` | `feat/t04-78-stage-renderer-adapters` (`e629328`) | `2914642` | 1 | `pronta_para_integracao_t3_local_only` |
| 80 | [`PR-T04-080`](./PR-T04-080.md) | `feat/t04-80-slots-dice-coin-visual-polish-and-zero-rerender` | `feat/t04-79-roulette-performance-and-visual-refinement` (`2914642`) | `c67be36` | 1 | `pronta_para_integracao_t3_local_only` |
| 81 | [`PR-T04-081`](./PR-T04-081.md) | `feat/t04-81-recovery-and-interactive-panel-hardening` | `feat/t04-80-slots-dice-coin-visual-polish-and-zero-rerender` (`c67be36`) | `a8c40fd` | 1 | `pronta_para_integracao_t3_local_only` |
| 82 | [`PR-T04-082`](./PR-T04-082.md) | `feat/t04-82-sdk-parity-and-recovery-unit-tests` | `feat/t04-81-recovery-and-interactive-panel-hardening` (`a8c40fd`) | `15b7328` | 2 | `pronta_para_integracao_t3_local_only` |
| 83 | [`PR-T04-083`](./PR-T04-083.md) | `feat/t04-83-e2e-perf-benchmark-and-real-gpu-validation` | `feat/t04-82-sdk-parity-and-recovery-unit-tests` (`15b7328`) | `1c70a3f` | 2 | `pronta_para_integracao_t3_local_only` |
| 84 | [`PR-T04-084`](./PR-T04-084.md) | `feat/t04-84-visual-deliverables-perf-and-gpu-reports` | `feat/t04-83-e2e-perf-benchmark-and-real-gpu-validation` (`1c70a3f`) | `c0630dd` | 2 | `pronta_para_integracao_t3_local_only` |
| 85 | [`PR-T04-085`](./PR-T04-085.md) | `feat/t04-85-t3-handoff-manifests-and-bundle` | `feat/t04-84-visual-deliverables-perf-and-gpu-reports` (`c0630dd`) | `HEAD (fechamento 06D)` | 2 | `pronta_para_integracao_t3_local_only` |
| 86 | [`PR-T04-086`](./PR-T04-086.md) | `feat/t04-86-consumer-sdk-020-local-install` | `feat/t04-85-t3-handoff-manifests-and-bundle` (`297ad6c`) | `d43edf9..e527b54` | 3 | `pronta_para_integracao_t3_local_only` |
| 87 | [`PR-T04-087`](./PR-T04-087.md) | `feat/t04-87-stage-presentation-session-migration` | `feat/t04-86-consumer-sdk-020-local-install` (`e527b54`) | `3ed2fd3..1812c33` | 2 | `pronta_para_integracao_t3_local_only` |
| 88 | [`PR-T04-088`](./PR-T04-088.md) | `feat/t04-88-csp-p0-audit-and-guards` | `feat/t04-87-stage-presentation-session-migration` (`1812c33`) | `6695e11` | 1 | `pronta_para_integracao_t3_local_only` |
| 89 | [`PR-T04-089`](./PR-T04-089.md) | `feat/t04-89-roulette-and-slots-emerald-craft` | `feat/t04-88-csp-p0-audit-and-guards` (`6695e11`) | `7c1c418..8f6bdd7` | 2 | `pronta_para_integracao_t3_local_only` |
| 90 | [`PR-T04-090`](./PR-T04-090.md) | `feat/t04-90-dice-coin-and-controls-refinement` | `feat/t04-89-roulette-and-slots-emerald-craft` (`8f6bdd7`) | `782fc60` | 1 | `pronta_para_integracao_t3_local_only` |
| 91 | [`PR-T04-091`](./PR-T04-091.md) | `feat/t04-91-e2e-9-viewports-csp-gpu-and-visuals` | `feat/t04-90-dice-coin-and-controls-refinement` (`782fc60`) | `77d486a` | 1 | `pronta_para_integracao_t3_local_only` |
| 92 | [`PR-T04-092`](./PR-T04-092.md) | `feat/t04-92-visuals-semgrep-and-perf-reports` | `feat/t04-91-e2e-9-viewports-csp-gpu-and-visuals` (`77d486a`) | `4be9418..75aaf14` | 2 | `pronta_para_integracao_t3_local_only` |
| 93 | [`PR-T04-093`](./PR-T04-093.md) | `feat/t04-93-t3-final-handoff-manifests-and-bundle` | `feat/t04-92-visuals-semgrep-and-perf-reports` (`75aaf14`) | `HEAD (fechamento 07D)` | 2 | `pronta_para_integracao_t3_local_only` |
| 94 | [`PR-T04-094`](./PR-T04-094.md) | `feat/t04-94-audited-skills-and-provenance` | `feat/t04-93-t3-final-handoff-manifests-and-bundle` (`ab9d660`) | `2d325a3..0ab900d` | 2 | `pronta_para_integracao_t3_local_only` |
| 95 | [`PR-T04-095`](./PR-T04-095.md) | `feat/t04-95-mobile-baseline-audit-before` | `feat/t04-94-audited-skills-and-provenance` (`0ab900d`) | `d5b13e4` | 1 | `pronta_para_integracao_t3_local_only` |
| 96 | [`PR-T04-096`](./PR-T04-096.md) | `feat/t04-96-native-web-polish-viewport-forms-touch` | `feat/t04-95-mobile-baseline-audit-before` (`d5b13e4`) | `f57700a..ad14035` | 2 | `pronta_para_integracao_t3_local_only` |
| 97 | [`PR-T04-097`](./PR-T04-097.md) | `feat/t04-97-motion-tokens-and-coinflip-60fps` | `feat/t04-96-native-web-polish-viewport-forms-touch` (`ad14035`) | `1719cc8..f8dcca1` | 2 | `pronta_para_integracao_t3_local_only` |
| 98 | [`PR-T04-098`](./PR-T04-098.md) | `feat/t04-98-emerald-assets-avif-webp-optimization` | `feat/t04-97-motion-tokens-and-coinflip-60fps` (`f8dcca1`) | `4eb8742..2859110` | 2 | `pronta_para_integracao_t3_local_only` |
| 99 | [`PR-T04-099`](./PR-T04-099.md) | `feat/t04-99-mobile-visual-qa-11-viewports-and-lighthouse` | `feat/t04-98-emerald-assets-avif-webp-optimization` (`2859110`) | `c709193..5d3ca6c` | 3 | `pronta_para_integracao_t3_local_only` |
| 100 | [`PR-T04-100`](./PR-T04-100.md) | `feat/t04-100-3d-spec-security-handoff-manifests-bundle` | `feat/t04-99-mobile-visual-qa-11-viewports-and-lighthouse` (`5d3ca6c`) | `HEAD (fechamento 08D.1)` | 2 | `pronta_para_integracao_t3_local_only` |
| 101 | [`PR-T04-101`](./PR-T04-101.md) | `feat/t04-101-graphics-baseline-before-10d` | `feat/t04-100 (`19a3443`)` | `abcaad7` | 1 | `pronta_local_only` |
| 102 | [`PR-T04-102`](./PR-T04-102.md) | `feat/t04-102-phase2a-webgl-hygiene` | `feat/t04-101 (`abcaad7`)` | `1cbd71d` | 1 | `pronta_local_only` |
| 103 | [`PR-T04-103`](./PR-T04-103.md) | `feat/t04-103-phase2a-render-on-demand` | `feat/t04-102 (`1cbd71d`)` | `77f990e` | 1 | `pronta_local_only` |
| 104 | [`PR-T04-104`](./PR-T04-104.md) | `feat/t04-104-phase2a-dice-shadow-and-replay-fix` | `feat/t04-103 (`77f990e`)` | `7481b60` | 1 | `pronta_local_only` |
| 105 | [`PR-T04-105`](./PR-T04-105.md) | `feat/t04-105-phase2a-coinflip-material-polish` | `feat/t04-104 (`7481b60`)` | `4ab6e72` | 1 | `pronta_local_only` |
| 106 | [`PR-T04-106`](./PR-T04-106.md) | `feat/t04-106-phase2b-roulette-25d-assets` | `feat/t04-105 (`4ab6e72`)` | `417dc60` | 1 | `pronta_local_only` |
| 107 | [`PR-T04-107`](./PR-T04-107.md) | `feat/t04-107-phase2b-roulette-25d-renderer` | `feat/t04-106 (`417dc60`)` | `3c072ec` | 1 | `pronta_local_only` |
| 108 | [`PR-T04-108`](./PR-T04-108.md) | `feat/t04-108-phase2b-slots-25d-atlas` | `feat/t04-107 (`3c072ec`)` | `c1b062b` | 1 | `pronta_local_only` |
| 109 | [`PR-T04-109`](./PR-T04-109.md) | `feat/t04-109-phase2b-slots-25d-renderer` | `feat/t04-108 (`c1b062b`)` | `5087717` | 1 | `pronta_local_only` |
| 110 | [`PR-T04-110`](./PR-T04-110.md) | `feat/t04-110-graphics-qa-visuals-and-regressions` | `feat/t04-109 (`5087717`)` | `5c47019, d976705, 662d123` | 3 | `pronta_local_only` |
| 111 | [`PR-T04-111`](./PR-T04-111.md) | `feat/t04-111-10d-reports-and-10d1-repo-audit` | `feat/t04-110 (`662d123`)` | `361d0b3` | 1 | `pronta_local_only` |
| 112 | [`PR-T04-112`](./PR-T04-112.md) | `feat/t04-112-simplified-portfolio-shell-and-existing-4` | `feat/t04-111 (`361d0b3`)` | `7013572, 7a6c9e2` | 2 | `pronta_local_only` |
| 113 | [`PR-T04-113`](./PR-T04-113.md) | `feat/t04-113-mines-and-wheel-interactive-demos` | `feat/t04-112 (`7a6c9e2`)` | `433f10b, 7bceefc` | 2 | `pronta_local_only` |
| 114 | [`PR-T04-114`](./PR-T04-114.md) | `feat/t04-114-crash-and-jackpot-visual-demos` | `feat/t04-113 (`7bceefc`)` | `e158321, f7aec0c` | 2 | `pronta_local_only` |
| 115 | [`PR-T04-115`](./PR-T04-115.md) | `feat/t04-115-eight-original-cards-and-gallery-routes` | `feat/t04-114 (`f7aec0c`)` | `33aad77, e5ad818` | 2 | `pronta_local_only` |
| 116 | [`PR-T04-116`](./PR-T04-116.md) | `feat/t04-116-portfolio-qa-videos-and-regressions` | `feat/t04-115 (`e5ad818`)` | `ca1edf1, 4bc1357` | 2 | `pronta_local_only` |
| 117 | [`PR-T04-117`](./PR-T04-117.md) | `feat/t04-117-handoff-manifests-and-bundle-10d1` | `feat/t04-116 (`4bc1357`)` | `HEAD (fechamento 10D + 10D.1)` | 1 | `pronta_para_integracao_t3_local_only` |
