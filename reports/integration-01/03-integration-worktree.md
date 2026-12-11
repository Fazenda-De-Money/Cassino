# 03 — Worktree de integração

- Caminho: `/home/curto-circuito/Documentos/DEV/Cassino-integration-01`
- Branch: `integration/mission-01-security-frontend` criada a partir de `b66d913a` (SECURITY-RC-01).
- Dependências: Player com `npm ci --ignore-scripts` (lockfile rastreado). Backoffice com `pnpm install --frozen-lockfile --ignore-scripts` usando o `pnpm-lock.yaml` **local** de A (sha256 `507307b934ea2046d96001bc5036629ae7a4428b39bb31d5b59b03828aae2449`; arquivo ignorado pelo Git → INT-LOW-06).
- Toolchain (mise): Node 24.23, npm 11.21.3, pnpm 10.34.5, Go 1.26.11, PostgreSQL 17.12, Redis 8.12.
- Artefatos locais (`evidence/`, `screenshots/`, `videos/`, `review/`) **não** são versionados; ficam listados em `checksums.sha256`.
