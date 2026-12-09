# Arquitetura de Preview CMS Local (`/backoffice/content`)

## Remediação de `TB-HIGH-004` (`Commit 0718dd07`)

- Removidas integralmente todas as referências quebradas/obsoletas que apontavam para `player.localhost:3302`, `admin.localhost:3310`, `/fairness` e `/controls`.
- Criado `apps/backoffice/src/lib/preview/content-fixtures.ts` (`INITIAL_CMS_PREVIEW_MODULES`) com 8 módulos editoriais em fixture isolada (`PREVIEW_LOCAL_FIXTURE`):
  1. `banners` — Banners Institucionais
  2. `notices` — Textos e Avisos
  3. `covers` — Capas do Catálogo
  4. `categories` — Categorias
  5. `brand_palette` — Identidade Visual e Paleta
  6. `ordering` — Ordenação de Vitrine
  7. `schedule` — Agendamento Editorial
  8. `preview` — Pré-visualização Antes de Publicar
- Atualizada `apps/backoffice/src/app/backoffice/content/page.tsx` com banner permanente `PREVIEW LOCAL ISOLADO — NÃO PERSISTIDO NO BANCO`, editor interativo apenas em memória React do cliente, pré-visualização ao vivo e botão `Restaurar fixture padrão`.
- Nenhuma campanha de incentivo financeiro, bônus ou aposta com dinheiro real foi adicionada (`REMOTE_PUBLICATION_ALLOWED = FALSE`).

## Verificação Playwright (`:3523`)

- `isolatedWarning: true`, `noBrokenLegacyLinks: true`. Screenshot: `screenshots/09-backoffice-content-cms.png`.
