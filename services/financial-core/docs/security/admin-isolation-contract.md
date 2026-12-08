# Contrato de Isolamento Administrativo (`player.localhost` × `admin.localhost`) — Missão `05B`

- **Escopo:** Separação física/lógica entre a aplicação do jogador (`player.localhost`) e o Backoffice administrativo (`admin.localhost`), sem alterar o estado atual do repositório `core-zero-t03-backoffice`.
- **Viabilidade local verificada:** `getent hosts player.localhost admin.localhost` e `socket.getaddrinfo` resolvem ambos os domínios localmente (`::1` e `127.0.0.1`, `RFC 6761`). Em testes e servidores de desenvolvimento, abrir listeners e clientes em `tcp4` (`127.0.0.1`) ou dual-stack evita falhas de conexão caso apenas IPv4 escute na porta.

## 1. Por que Portas Distintas Não Isolam Cookies (`RFC 6265`)

Pelo modelo de escopo de cookies da `RFC 6265 §8.5`, cookies em navegadores são chaveados por **domínio (`host`) e caminho (`Path`)**, ignorando a **porta TCP**. Assim, `http://127.0.0.1:3002` e `http://127.0.0.1:3000` compartilham o mesmo repositório de cookies no navegador — exigindo que `pam-proxy.ts` reescreva prefixos manualmente e deixando margem a colisão de sessão no mesmo host.

A separação em origens lógicas **`player.localhost`** e **`admin.localhost`** com cookies **host-only** (atributo `Domain` omitido) garante isolamento nativo no `CookieJar` do navegador sem compartilhamento de estado entre domínios.

## 2. Parâmetros Obrigatórios por Origem

| Propriedade | `player.localhost` (Player BFF) | `admin.localhost` (Backoffice Independente) |
| --- | --- | --- |
| **Aplicação / Rotas** | Home, catálogo, conta, histórico sintético | Somente rotas operacionais; zero links no menu do player |
| **Cookies de sessão (`host-only`)** | `cz_player_sid` (`HttpOnly`, `SameSite=Lax`, sem `Domain`) | `cz_admin_sid` (`HttpOnly`, `SameSite=Strict`, sem `Domain`) |
| **Cookie CSRF** | `cz_player_csrf` (`SameSite=Lax`, vinculado à sessão) | `cz_admin_csrf` (`SameSite=Strict`, vinculado à sessão) |
| **JWT `iss` / `aud`** | `core-zero-pam-player` / `core-zero-player-bff` | `core-zero-pam-admin` / `core-zero-admin-api` |
| **Store de sessão / chaves HMAC** | Store e segredo independentes do admin | Store e segredo independentes do player |
| **Escopos mínimos** | `player:self:read`, `player:self:write` | Escopos granulares por papel (`support`, `operator`, `auditor`, `access_admin`) |
| **MFA / Step-Up** | Opcional por conta (`aal1`/`aal2`) | **MFA obrigatória fail-closed** no login + **reautenticação** (`<= 5 min`) em ação crítica |
| **CORS / Origem / CSRF** | Allowlist exata `http://player.localhost:*`; mutações exigem `Origin` exato + `X-CSRF-Token` | Allowlist exata `http://admin.localhost:*`; mutações exigem `Origin` exato + `X-CSRF-Token` |
| **Rate limiting e Revogação** | Por IP/conta; revogação imediata no servidor por `sid`/`jti` | Mais estrito no login/MFA/step-up; revogação imediata bloqueia requisições subsequentes |
| **Auditoria** | Logs estruturados sem senhas/tokens/cookies | Trilha obrigatória para login, MFA falho, tentativa bloqueada e ações sensíveis |

## 3. Proibições Absolutas no Backoffice

1. **Zero adulteração matemática:** É proibido expor endpoints, flags ou painéis para alterar resultados de rodadas, seed/RNG retroativamente ou personalizar probabilidades/RTP por jogador.
2. **Zero mutação direta de saldo:** Nenhuma rota administrativa escreve diretamente saldo em `wallets` ou edita `ledger_entries`; ajustes futuros legítimos devem passar exclusivamente pelo Financial Core por lançamento compensatório (`REVERSAL`) autorizado e auditado.
3. **Zero redefinição arbitrária de senhas ou cadastro admin público:** Contas administrativas não são criadas na rota pública de signup; recuperação e troca de privilégio exigem fluxo restrito, separação Maker/Checker quando aplicável e trilha completa.
