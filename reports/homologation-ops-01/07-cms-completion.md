# 07 — Conclusão do CMS no Player (`category`, `cover`, `brand`)

- **Commit:** `c63d1186`.
- **Alterações Implementadas:**
  - `apps/player/src/lib/cms/types.ts`: adicionados `categories`, `covers` e `brand` a `PlayerCmsContent` e `EMPTY_CMS`.
  - `apps/player/src/lib/server/cms.ts`: `mapSnapshot` passou a validar no servidor:
    - `category`: chaves `destaques | slots | classicos | outros`, texto puro sem `<`/`>` e sem vocabulário promocional.
    - `cover`: exclusivamente para as `15` rotas em `AUTHORIZED_DEMO_ROUTES` (nunca reativa `crash`, `pgsoft-h5` ou arcades bloqueados), com `licenseRef` válido (`LIC-...`) e URLs same-origin `/api/cms/asset/:id`.
    - `brand`: exige `tradeName === "Esmeralda Bet"`, cores dentro de `BRAND.palette` e chaves dentro de `BRAND.assets`.
  - `apps/player/src/app/catalog/page.tsx`, `ScreensA.tsx`, `shared/ui.tsx`: `CatalogPage` injeta `getPublishedContent()` via SSR; prateleiras, chips de categorias, títulos/descrições de `/catalog`, `Cover` (`coverOverride`) e nota institucional de marca consomem os itens publicados com fallback estático transparente (`CLS 0`).

## Evidências

- **Vitest (`cms-published-content.test.ts`):** `5/5` testes aprovados, incluindo rejeição de `/demos/crash`, `/jogos/pg/fortune-tiger`, `licenseRef` inválido, marca externa e marcações XSS.
- **E2E (`e2e-ops-features.mjs`):** upload PNG 480×600 (`LIC-OPS-2026-01`), aprovação Maker-Checker (`admin.one` cria/submete -> `admin.two` aprova/publica), renderização comprovada em `/` e `/catalog?cat=destaques`, rollback editorial (`v2` criado) e arquivamento limpo restaurando estado padrão.
