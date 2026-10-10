# 02 — Contadores, Mascote, Pop-ups, Banco Conceitual e Compatibilidade CORE_ZERO (`13D.1`)

## 1. Créditos Fictícios e Contadores Animados (Seção 7)
- **Formatação segura:** Minor units inteiros (`100000` -> `1.000,00 FCRED`, política `HALF_EVEN`, zero floats em domínio financeiro/fictício).
- **Estabilidade & UX:** CSS `font-variant-numeric: tabular-nums` + `min-w-[10ch]` evita jitter horizontal durante a interpolação (`requestAnimationFrame` + `easeOutCubic` `420ms`).
- **Sincronia anti-spoiler (`10D`):** Contadores de saldo e resultado atualizam **somente** após entrada em `REVEALING`/`COMPLETED`, nunca antes da parada dos rolos.
- **Reduced Motion & Limite Ético:** Em `prefers-reduced-motion: reduce`, valor atualiza instantaneamente (`0ms` tween). Sem contagem sonora crescente de moedas ou destaque pulsante para estimular novas rodadas.

## 2. Mascote Autoral & Avaliação de Técnicas (Seção 8)
- **Identidade 100% original:** **Guardião Lince Esmeralda** (`mascot-lynx-emerald.{avif,webp}`), felino geométrico esculpido em cristal esmeralda e latão — zero semelhança com o tigre PG Soft (sem óculos escuros, sem jaqueta vermelha, sem bilhete promocional).
- **Comparação técnica:** Spritesheet frame-a-frame desperdiça VRAM; **`Spine Runtimes` = `LICENSE_BLOCKED`** (exige licença comercial Spine Editor); Mesh deformation é opcional em `PIXI.MeshPlane`. **Solução adotada:** composição modular leve (`<picture>` AVIF/WebP + transform CSS compositor-only para respiração ambiental **independente** de ganhos/perdas, congelada sob `prefers-reduced-motion`).

## 3. Pop-ups e Alternativa Neutra Acessível (Seção 9)
- **Referência (`POPUP_OBSERVED` / `POPUP_DOCUMENTED`):** Banner `Win 48.00` (contraste `2.13:1` sem contorno), `Big/Mega/Super Mega Win` com chuva de moedas.
- **Alternativa CORE_ZERO (`NeutralResultOverlay.tsx`):** Modal acessível (`role="dialog" aria-modal="true"`, `useModalAccessibility`, trava de foco, fechamento via `Escape`, clique externo ou botão `Fechar`), fundo grafite/esmeralda WCAG AA (`> 10:1`), exibindo combinação, regra aplicada e variação fictícia `FCRED` de forma objetiva.

## 4. Compatibilidade Cross-Worktree & Licenças (Seções 2 & 10)

| Worktree / Origem | Componentes Reutilizáveis Inspecionados | Preservação / Status |
|---|---|---|
| `core-zero-t01-nextgen` | Infra Go + `migrations/000001..000007` (ledger ACID, RLS, outbox, roles) | Intacto (T1 owner SQL/Supabase) |
| `core-zero-t02-game-engine` | `consumer-lab/src/` (`StagePresentationSession`, `VisualOp`, `RendererAdapter`, `ControlledClock`, `SystemClock`, `PresentationStateController`, `EventBook V1`) + `@core-zero/consumer-lab@0.2.0` | Congelado e reutilizado 100% via `usePresentationController` |
| `core-zero-t03-unified-07c` | `HEAD = e54a7d2`, shell desktop & componentes UI (`components/ui/*`, `presentation-05d/*`) | Não modificada (`LOCAL_ONLY`) |
| `core-zero-t04-player-mobile` | `EmeraldSlotsStage`, `createStageAdapterPair`, `useModalAccessibility`, `createNeutralSoundCue` | Reutilizados diretamente na PoC `/mobile-shell-preview/poc-13d1` |
| **OSS Auditados (`T02/docs/research`)** | `open-rgs` (`MIT`, `7e932ff`), `math-sdk` (`MIT`, `141b4e8`), `boardgame.io` (`MIT`, `47adef2`) | Padrões clean-room adotados (`EventBook` sequencial, `STRIP_SECRETS`); 4 repos do usuário (`BrixCasino`, `swaga`, `CSGOHunt`, `sportsbook-casino-platform`) permanecem **`LICENSE_BLOCKED`** (`license: null`) |

## 5. Modelagem Conceitual PostgreSQL / Supabase (Seção 11 — Sem Migrations Remotas)
Responsabilidade de execução SQL permanece exclusiva com **T1**. Esquema conceitual educacional futuro (zero tabelas de depósito, saque, PIX, apostas ou premiação monetária):
- `demo_sessions` (`id uuid pk`, `created_at timestamptz`, `currency text check (currency = 'FCRED')`, `initial_credits_minor bigint`, `synthetic boolean default true`)
- `demo_fixtures` (`id text pk`, `model_id text`, `spec_digest text`, `event_book jsonb`)
- `demo_presentation_events` (`id bigserial pk`, `session_id uuid fk`, `fixture_id text fk`, `final_visual_state text`, `occurred_at timestamptz`)
- `demo_accessibility_prefs` (`session_id uuid pk`, `reduced_motion boolean`, `fallback_svg boolean`, `sound_enabled boolean`)
- `demo_asset_versions` (`asset_key text pk`, `sha256 text`, `width int`, `height int`, `license text`)
- `demo_qa_evidences` (`run_id uuid pk`, `viewport text`, `axe_violations int`, `lighthouse_perf int`, `webm_sha256 text`)
