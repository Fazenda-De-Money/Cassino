# Plano de Upgrades — Terminal 3: Frontend & PAM/Back-office (`CORE_ZERO` Missão 07C)

Plano destinado ao **Terminal 3 (PAM, Back-office e futuro Player Frontend)** com base na análise direta do Grupo D (`next-shadcn-dashboard-starter`, `refine`, `pixijs`, `phaser`, `ory/kratos`, `openfga`), preservando integralmente a worktree atual do Terminal 3 sem edições diretas.

## 1. Oportunidades Identificadas
1. **Arquitetura do Futuro Player Frontend Experimental (`P4`)**: combinar shell `Next.js 16 + React 19` (BFF `server-only`) com renderização **`PixiJS v8`** (`WebGPU/WebGL/Canvas` lazy + `AccessibilitySystem`) e HUD DOM acessível exibindo créditos `FCRED` (`int64`).
2. **Back-office Sem Exposição de API Key + Cursor Keyset (`P1/P4`)**: adotar BFF estrito (`data.ts` `import 'server-only'`) e adaptar `DataTable` (`@tanstack/react-table` v9 + `nuqs`) para paginação por `next_cursor` do `CORE_ZERO` (`/v1/wallets/{id}/entries`).
3. **Identidade Headless + AAL2 (`ory/kratos`) + ReBAC (`openfga`) (`P1`)**: suprir ausência de sessão humana/MFA (`RR-07`) usando Kratos (`Apache-2.0`, fora módulos OEL) com `Tokenizer` JWT + OpenFGA (`HIGHER_CONSISTENCY` em mutações financeiras).
4. **Governança de Design System, A11y e Testes Automatizados (`P2/P4`)**: cobrir a ausência de testes do starter com Vitest + `TestWrapper`, `oxlint` (`shadcn/no-raw-colors`, `jsx-a11y/*`) e `pixelmatch` no canvas.

## 2. Referências Específicas de Código
- **`Kiranism/next-shadcn-dashboard-starter`**: `src/styles/theme.css`, `.oxlintrc.json:40-50`, `src/features/<name>/api/{types.ts,data.ts,service.ts,queries.ts}`, `src/components/data-table/data-table.tsx:95-248`, `src/hooks/use-data-table.ts:75-306`, `src/app/dashboard/layout.tsx:33-60`.
- **`refinedev/refine`**: `packages/core/src/components/containers/refine/index.tsx:38-151`, `packages/core/src/hooks/accessControl/useCan/index.spec.tsx`.
- **`pixijs/pixijs`**: `src/app/{Application.ts:248-261,ResizePlugin.ts:72-192}`, `src/rendering/renderers/autoDetectRenderer.ts:88-177`, `src/accessibility/AccessibilitySystem.ts:90-347`, `src/rendering/renderers/shared/GCSystem.ts:96-165`, `scripts/test.mts:25-149`.
- **`phaserjs/phaser`**: `src/core/TimeStep.js:37-188`, `src/scale/ScaleManager.js:126-349` (referência auxiliar apenas).
- **`ory/kratos`**: `session/{session.go:77-153,manager_http.go:102-350,tokenizer.go:75-150}`, `selfservice/hook/web_hook.go:68-150`, `README.md:134-139` (fronteira OEL).
- **`openfga/openfga`**: `internal/graph/{builder.go:73-106,cached_resolver.go:37-208,check.go:51-350}`, `assets/tests/consolidated_1_1_tests.yaml`.

## 3. Soluções Propostas
1. **Player Frontend Experimental**:
   - Shell Next.js 16 + BFF proxy autenticando usuário via Kratos e trocando sessão por JWT curto (`sub=owner_id`, `role=player`) aceito em `CORE_ZERO` (`/v1/*`). Browser nunca armazena `CORE_ZERO_CLIENT_API_KEY`.
   - Palco gráfico em **`PixiJS v8`** (`autoDetectRenderer` `['webgpu','webgl','canvas']` com `import()` dinâmico, `GCSystem` e `contextlost` handler), controlado por HUD React + Base UI acessível (`prefers-reduced-motion`, navegação por teclado integrada ao `AccessibilitySystem`).
   - Máquina de estados UI/Zustand: `IDLE -> RESERVING (Idempotency-Key) -> PLAYING -> SETTLING -> RECONCILED`, formatando `int64` (`FCRED`) sem `float`.
   - Usar `Phaser` apenas se algum jogo futuro exigir física/Tilemap em rota dinâmica isolada (`ssr: false`).
2. **Back-office Upgrades**:
   - Usar `@tanstack/react-table` **v9** + `<table.Subscribe>` + `nuqs` (evitando `@refinedev/react-table` preso em v8), estendendo `DataTablePagination` para cursor (`next_cursor`/`has_more`).
   - Adotar as interfaces headless de `@refinedev/core` (`DataProvider`, `AuditLogProvider`, `AccessControlProvider`) desacopladas de UI.
   - Autenticar operadores via Kratos com exigência de `aal2` (TOTP/WebAuthn — escopo 100% Apache-2.0) e checar permissões no BFF via OpenFGA `Check(..., HIGHER_CONSISTENCY)` para `grants`, `reverse` e `reconciliations`.
   - Propagar `traceparent` W3C do BFF até `Kratos -> OpenFGA -> CORE_ZERO`.

## 4. Ordem de Implementação
1. Configurar Kratos (`aal1`/`aal2` + `Tokenizer` JWT compatível com `CORE_ZERO_TOKEN_SECRET`/`JWKS` + hook `PostRegistration` criando carteira) e OpenFGA (`wallet`/`reconciliation_run` model + YAML Matrix Tests).
2. Plug-in BFF no Back-office (`server-only` `data.ts` + `DataProvider` keyset cursor + `useCan` via `/api/authz/check`).
3. Suíte Vitest + `oxlint` (`no-raw-colors`, `jsx-a11y/*`) no Back-office.
4. Protótipo isolado do Player Frontend Experimental (`PixiJS v8` + HUD React + fluxo Two-Phase via BFF).

## 5. Dependências
- Endpoint `BearerJWTAuth` ativo no Terminal 1 (`core-zero-financial-core`) e alinhamento de `iss`/`aud`/`sub`/`role`.
- APIs do Terminal 2 para iniciar/liquidar rodadas de jogo a partir do BFF ou Gateway.

## 6. Testes Necessários
- **OpenFGA YAML Matrix Tests**: validar isolamento `player A` vs `player B`, `auditor` read-only e exigência de `admin` + `aal2` em `/grants` e `/reverse`.
- **Vitest + Testing Library**: formatadores `int64` (`FCRED`), máquina de estados Two-Phase no Player e fallback erro `409`/`422`.
- **A11y & Visual**: `oxlint --deny-warnings` (`jsx-a11y`, `no-raw-colors`) + captura visual `pixelmatch` no canvas PixiJS + simulação `webglcontextlost`.

## 7. Metas Mensuráveis
- **0** segredos/API keys enviados ao bundle client-side.
- **100%** das ações financeiras sensíveis no Back-office protegidas por `aal2` + OpenFGA `HIGHER_CONSISTENCY` + `Idempotency-Key`.
- **60 fps** estáveis no canvas PixiJS com `GCSystem` ativo, suporte completo a teclado (`AccessibilitySystem`) e paginação de extrato `< 50 ms` via keyset cursor.

## 8. Sugestão de Fatiamento em Futuras PRs
- `PR-T03-NEXT-01`: Integração Ory Kratos (Apache-2.0, AAL2 + `Tokenizer` JWT) e webhook de onboarding de carteira.
- `PR-T03-NEXT-02`: Modelo ReBAC OpenFGA + YAML Matrix Tests + hook `useCan` via BFF.
- `PR-T03-NEXT-03`: DataTable v9 keyset cursor (`/entries`, `/audit-events`, `/reconciliations`) + suíte Vitest + `oxlint`.
- `PR-T03-NEXT-04`: Player Frontend experimental (`PixiJS v8` + HUD DOM acessível + Two-Phase BFF state machine).
