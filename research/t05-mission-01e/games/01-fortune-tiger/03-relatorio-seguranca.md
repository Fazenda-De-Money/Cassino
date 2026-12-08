# 03. Relatório de Segurança — Fortune Tiger (`T05`)

- **Isolamento de rede:** bind estrito em `127.0.0.1:3505` (recusa qualquer host diferente em `server.mjs`); zero acesso a CAIS, PostgreSQL (`5435`/`5438`/`5442`), Redis (`6389`) ou credenciais externas.
- **CSP e cabeçalhos HTTP:** `default-src 'self'`, `script-src 'self'` (sem `'unsafe-eval'`), `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Cache-Control: no-store`.
- **Proibição de path traversal:** `server.mjs` resolve caminhos contra `PUBLIC_DIR + path.sep` e rejeita escapes com HTTP `403`.
- **Integridade de jogo:** zero RNG local, zero manipulação (`点杀`/`isinfluencer`), zero aposta ou moeda real (`real_money_enabled: false`, `FCRED` sintético).
- **Gate PRUMO `secrets-scan`:** `0` correspondências de segredos ou chaves em todo o histórico do worktree T05.
