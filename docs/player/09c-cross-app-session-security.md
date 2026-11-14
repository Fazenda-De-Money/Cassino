# Isolamento Cross-App de Cookies e Sessões (`:3000` vs `:3002`) — 09C

**Problema (RFC 6265 §5.1.3):** navegadores compartilham cookies por hostname (`127.0.0.1`) entre portas distintas. Antes da 09C, Back-Office (`127.0.0.1:3000`) e Player Frontend (`127.0.0.1:3002`) usavam os mesmos nomes (`igc_access`, `igc_refresh`, `igc_csrf`), fazendo com que o login no mesmo navegador sobrescrevesse a sessão da outra aplicação.

## Solução Adotada no Terminal 3 (`apps/player`)

| Aplicação | Porta | Cookies no Navegador | Cookies Enviados ao PAM |
| :--- | :--- | :--- | :--- |
| Back-Office Admin (`apps/backoffice`) | `127.0.0.1:3000` | `igc_access`, `igc_refresh` (`Path=/api/v1/auth`), `igc_csrf` | Direto |
| Player Frontend (`apps/player`) | `127.0.0.1:3002` | `czp_access`, `czp_refresh` (`Path=/api/auth`), `czp_csrf` | BFF traduz apenas `czp_*` -> `igc_*` via `translateBrowserCookiesForPam` |

## Invariantes de Segurança

1. **Descarte Estrito de Cookies Cruzados:** `forwardToPam` ignora qualquer cookie `igc_*` oriundo de `:3000` enviado pelo browser ao domínio `127.0.0.1:3002`; apenas `czp_*` é traduzido para o upstream PAM.
2. **Separação Estrita de Papéis:**
   - `:3002` (`login`, `mfa/verify`, `me` e `requireAuthenticatedPlayer`) aceita exclusivamente `role === "PLAYER"`; qualquer papel administrativo recebe `403 ADMIN_ROLE_FORBIDDEN_IN_PLAYER` com limpeza apenas de `czp_*` e revogação server-side da sessão recém-emitida (sem afetar `igc_*` de `:3000`).
   - `:3000` preserva o bloqueio já existente de `PLAYER` em rotas administrativas (`403`).
3. **Storage:** tanto `igc_*` quanto `czp_access` / `czp_refresh` permanecem estritamente em cookies `HttpOnly`, protegidos por regra `.semgrep-player.yml` contra uso de `localStorage`.
