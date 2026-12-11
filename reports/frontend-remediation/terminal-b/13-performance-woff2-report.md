# Relatório de Performance e Migração WOFF2 (`TB-MED-004`)

## Alterações Realizadas (`Commit 5546e795`)

- **`apps/player/src/app/layout.tsx` & `globals.css`**:
  - Substituídos carregamentos `.ttf` (`LiberationSans-Regular.ttf`, `LiberationSans-Bold.ttf`, `LiberationMono-Regular.ttf`, `NotoSerifDisplay-*.ttf`, totalizando >1,3 MB) por `UbuntuSans-Variable.woff2` (59 KB) e `NotoSerifDisplay-Bold.woff2` (20,6 KB).
  - `--font-emerald-mono` migrada para stack monospace nativa do sistema sem fonte `.ttf` adicional.
- **`apps/backoffice/src/app/layout.tsx` & `globals.css`**:
  - Copiados `UbuntuSans-Variable.woff2` e `NotoSerifDisplay-Bold.woff2` para `apps/backoffice/src/app/fonts/` e atualizado `localFont` para `.woff2`; `--font-admin-mono` em monospace nativa.

## Medição Real via CDP (`http://127.0.0.1:3522/`, 1440x900)

- **LCP:** `172 ms`
- **CLS:** `0.0008`
- **TaskDuration acumulada CDP:** `288 ms`
- **Fontes transferidas na Home:** `["UbuntuSans_Variable-s.0e4wuvaxot6fa.woff2"]`
- **`ttfLoaded`:** `false` (zero arquivos `.ttf` baixados)
- **`woff2Loaded`:** `true`
- **`pixiInHomeChunks`:** `false` (chunks PixiJS isolados sob demanda nos jogos)
