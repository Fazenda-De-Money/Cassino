# Missão 13D.2 — Biblioteca de 12 Componentes Compartilhados & Schema Supabase Referencial

## 1. Mapeamento dos 12 Componentes Genéricos (`apps/player`)

| # | Componente Nominal | Implementação no Workspace T4 | Papel |
| --- | --- | --- | --- |
| 1 | `SceneCompositor` | `src/components/game-lab-13d2/ScenePrimitives.tsx` | Compõe camadas: cabeçalho de mascote, palco central e barra de resultado |
| 2 | `MascotRenderer` | `src/components/game-lab-13d2/ScenePrimitives.tsx` | Renderiza busto autoral (AVIF/WebP/JPG) e reage ao `VisualPresentationState` |
| 3 | `SpriteRenderer` | `src/components/game-lab-13d2/ScenePrimitives.tsx` | `<picture>` AVIF -> WebP -> JPG com fallback tipado |
| 4 | `ReelRenderer` | `src/components/game-lab-13d2/ScenePrimitives.tsx` | Renderiza cilindros WebGL (`EmeraldSlotsStage` + SVG fallback) preservando SDK 0.2.0 |
| 5 | `TextureManager` | `src/lib/game-lab-13d2/runtime-controllers.ts` | Preload/cache/descarga de imagens autorais por URL |
| 6 | `AnimationController` | `src/lib/game-lab-13d2/runtime-controllers.ts` | Encapsula `usePresentationController` + `createStageAdapterPair("slots_3x1")` |
| 7 | `NumericDisplay` | `src/components/game-lab-13d2/ScenePrimitives.tsx` | Reutiliza `AnimatedFcredCounter` (60 fps rAF + `reducedMotion`) |
| 8 | `AccessibleResultDialog` | `src/components/game-lab-13d2/ScenePrimitives.tsx` | Reutiliza `NeutralResultOverlay` (modal neutro WCAG AA) |
| 9 | `AudioController` | `src/lib/game-lab-13d2/runtime-controllers.ts` | Síntese Web Audio discreta, desativada por padrão, zero autoplay |
| 10 | `ResponsiveStage` | `src/components/game-lab-13d2/ScenePrimitives.tsx` | Superfície `cz-min-h-dvh`, barra inferior de polegar e 0 overflow em `360..1440` |
| 11 | `SessionController` | `src/lib/game-lab-13d2/runtime-controllers.ts` | Cliente HTTP para `/api/game-lab-13d2/{catalog,session,demo-round}` |
| 12 | `FixtureProvider` | `src/lib/game-lab-13d2/fixture-provider.ts` | Proveedor determinístico local `FCRED` sem RNG/ledger |

## 2. Schema PostgreSQL / Supabase Referencial (Somente Dados Sintéticos)

> `LOCAL_ONLY = TRUE` — Nenhuma migration remota foi gerada ou executada. O SQL abaixo documenta o modelo compatível com as regras do Terminal 1 caso o projeto decida persistir sessões sintéticas no PostgreSQL no futuro.

```sql
create table if not exists public.lab_catalog_metadata (
  id smallserial primary key,
  slug text unique not null,
  title text not null,
  provider text not null,
  family text not null,
  official_url text not null,
  availability text not null check (availability in ('OBSERVED','DOCUMENTED','INFERRED','NOT_OBSERVED','UNAVAILABLE')),
  license_status text not null check (license_status in ('LICENSE_AUTHORIZED','LICENSE_BLOCKED')),
  implementation_status text not null check (implementation_status in ('IMPLEMENTED_ORIGINAL_DEMO','AUDIT_AND_SPEC_ONLY')),
  created_at timestamptz not null default now()
);

create table if not exists public.lab_synthetic_sessions (
  session_id uuid primary key,
  demo_slug text not null,
  credits_minor integer not null check (credits_minor >= 0),
  real_money_enabled boolean not null default false check (real_money_enabled = false),
  ledger_connected boolean not null default false check (ledger_connected = false),
  created_at timestamptz not null default now()
);

create table if not exists public.lab_synthetic_rounds (
  round_id uuid primary key,
  session_id uuid not null references public.lab_synthetic_sessions(session_id) on delete cascade,
  scenario_index smallint not null check (scenario_index >= 0),
  delta_minor integer not null,
  credits_after_minor integer not null check (credits_after_minor >= 0),
  event_book jsonb not null,
  created_at timestamptz not null default now()
);
```
