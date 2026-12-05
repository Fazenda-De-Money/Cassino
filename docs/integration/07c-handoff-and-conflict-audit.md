# 07C — Auditoria de Handoffs, Ancestral Comum e Mapa de Conflitos

- **Worktree de integração:** `/home/curto-circuito/Documentos/DEV/core-zero-t03-unified-07c`
- **Base T3 (`06C`):** `core-zero-t03-shell-04a` (`8f8419d`, `PR-T03-073`)
- **Handoff T4 (`06D`):** `core-zero-t04-player-mobile` (`feat/t04-85-t3-handoff-manifests-and-bundle`, `297ad6c`)
- **Ancestral comum (`git merge-base 8f8419d 297ad6c`):** `2d380ba` (`feat/t03-40-integrated-e2e-tests`)

## 1. Estado dos Handoffs Obrigatórios

| Origem | Artefato Lido / Verificado | Status na Missão 07C | Decisão |
| --- | --- | --- | --- |
| T4 (`06D`) | `docs/presentation-06d/05-t3-integration-handoff.md` | Lido e validado (`297ad6c`) | Integrar componentes mobile e palcos 06D preservando histórico sem squash |
| T4 (`07D`) | Ausente no cofre `core-zero-t04-player-mobile/docs/` | `PENDING_HANDOFF` | Bloquear importação de `pixi.js/unsafe-eval`; manter fallback SVG/DOM sob CSP estrita |
| T2 (`06B`) | `docs/integration/06b-service-auth-handoff.md`, `06b-consumer-sdk-package.md` | Lido (`06B` entregue; `:8081` offline neste terminal) | Preservar compatibilidade de contratos e separação estrita de audiences (`:8080` vs `:8081`) |
| T2 (`07B`) | `docs/audit/07b-mission-audit.md` | Presente no repo T2 (`UNAVAILABLE` como runtime `:8081` vivo neste ambiente) | Tratar `:8081` e `:8181` como `UNAVAILABLE` com degradação explícita sem bloquear o Player |
| T1 (`06A`) | `docs/security/06a-service-auth-contract.md` | Lido e validado | Emitir claim `nbf` junto de `iss`/`aud`/`jti`/`exp` em `token.ts`; preservar `aud=core-zero-financial-core` |
| T1 (`07A`) | Artefatos `docs/pam/07a-*` existentes no T4 (não há handoff `07a-*` formal em `core-zero-t01-nextgen/docs/security/`) | `PENDING_HANDOFF` | Preservar integralmente o isolamento `06C` (`:3410` admin vs `:3402` player) |

## 2. Matriz de Conflitos (`2d380ba..8f8419d` vs `2d380ba..297ad6c`)

| Área | Arquivos Modificados em Ambos | Diagnóstico | Estratégia |
| --- | --- | --- | --- |
| `AppShell.tsx` / `PlayerShell.tsx` | 0 conflitos | Modificados apenas no T3 (`04A.2`/`05C`/`06C`) | Conectar slots `MobileHeader`/`MobileDrawer`/`MobileSafeArea` do T4 |
| `globals.css` & tokens | 0 conflitos | T4 isolou estilos em `src/styles/*.css` | Importar `mobile-safe-area.css`, `motion-tokens.css` e `presentation-stage-05d.css` em `app/layout.tsx` |
| Rotas & Middleware/Proxy | 0 conflitos | T4 adicionou apenas `/mobile-shell-preview/*` | Integrar palcos em `/simulation/[model]` e remover motor legado `components/renderer` duplicado |
| `package.json` & lockfile | 0 conflitos | Idênticos entre T3 e T4 (`diff -u` vazio) | Manter sem edição |
| Configuração CSP (`next.config.ts`) | 0 conflitos | Bloqueia `'unsafe-eval'` | Proibir `pixi.js/unsafe-eval`; usar SVG/DOM determinístico até evidência `07D` |
| `apps/player/public/art/emerald/*.jpg` | 5 arquivos (`hero-emerald`, `model-*`) | Blobs SHA-1 100% idênticos entre T3 e T4 | Resolver add/add mantendo `--ours` sem divergência binária |

## 3. Topologia de Portas Loopback

- **Preservadas intactas:** `:3000`, `:3002`, `:3302`, `:3310`, `:8080` (`Financial Core`), `:8082` (`Payment Simulator`).
- **Novas portas integradas:** `http://player.localhost:3402` (`Player Integrado`) e `http://admin.localhost:3410` (`Admin Integrado`).
- **Offline neste ambiente:** `:8081` (`Game Engine`) e `:8181` (`Simulation Report`).
