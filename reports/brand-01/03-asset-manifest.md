# 03 — Manifesto de Assets Oficiais NobreBet

- **Masters preservados intactos (`docs/brand-masters/nobrebet/`):**
  - `asset-01-emblem-master.png` (`ASSET_01/ASSET_04`, `1254×1254`, SHA-256 `14070c77...cd60d`)
  - `asset-02-wordmark-master.png` (`ASSET_02`, `1254×1254`, SHA-256 `e67f590c...2a1c6`)
  - `asset-03-logo-full-master.png` (`ASSET_03`, `1254×1254`, SHA-256 `a19fa16b...915c3`)
- **Processamento:** Recorte limpo por alpha (`>= 16`) com remoção de ruído residual (`alpha < 8`), preservação integral de geometria/cores metálicas, composição horizontal a partir dos oficiais `ASSET_01 + ASSET_02` sem redesenho e sem conversão em SVG falso.
- **Total registrado em `asset-manifest.json`:** `29` arquivos (3 masters + 26 derivados em `apps/player/public/brand/nobrebet/`, `apps/backoffice/public/brand/nobrebet/` e `apps/*/src/app/{icon,apple-icon}.png`).
