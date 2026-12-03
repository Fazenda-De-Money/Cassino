# Contrato de Integração Local — Financial Core (`CORE_ZERO`)

Contrato oficial do Terminal 1 para integração local entre **PAM (Terminal 2)**, **Game Engine / Serviços Internos (Terminal 3)** e o **Financial Core (`core-zero-financial-core`)**.

## 1. Endereços e Portas Locais (Loopback-Only)

| Componente | Endereço Local | Observação |
|---|---|---|
| Financial Core HTTP API | `http://127.0.0.1:8080` | Bind padrão loopback; contrato OpenAPI em `GET /openapi.yaml` |
| PostgreSQL 17 (fonte de verdade) | `127.0.0.1:5432` | DB `corezero`, usuário local `postgres`, `synchronous_commit = on` |
| Redis 8 (cache não financeiro) | `127.0.0.1:6379` | Fail-open para metadados; `--protected-mode yes` |
| `pprof` (opcional, dev) | `127.0.0.1:<porta>` | Ativo somente quando `PPROF_ADDR` é loopback |

Variáveis e credenciais sintéticas padrão definidas em `scripts/local/env.sh` (exclusivas para laboratório local):

- `CORE_ZERO_CLIENT_API_KEY=core-zero-local-client-key` (autentica como `role=service`, `sub=client-api-key`)
- `CORE_ZERO_ADMIN_API_KEY=core-zero-local-admin-key` (autentica como `role=admin`, `sub=admin-api-key`)
- `CORE_ZERO_TOKEN_SECRET=core-zero-local-dev-hs256-secret-32b`
- `CORE_ZERO_TOKEN_ISSUER=core-zero-pam`
- `CORE_ZERO_TOKEN_AUDIENCE=core-zero-financial-core`

## 2. Autenticação e Modelo de Identidade (PAM JWT HS256 & API Keys)

Todas as rotas `/v1/*` e `/metrics` exigem credencial válida via `Authorization: Bearer <token>` ou `X-API-Key: <chave>`.
O cabeçalho `X-Actor-ID` é **sempre ignorado** para autenticação, autorização e auditoria.

### Claims obrigatórias do JWT HS256 emitido pelo PAM

```json
{
  "iss": "core-zero-pam",
  "aud": "core-zero-financial-core",
  "sub": "player-0001",
  "role": "player",
  "iat": 1796320000,
  "exp": 1796320900,
  "jti": "tok-0001",
  "scopes": ["wallet:read", "wallet:write"]
}
```

- `alg`: estritamente `HS256` (`alg=none` ou outros algoritmos são rejeitados com `401`).
- `iss`: deve corresponder exatamente a `CORE_ZERO_TOKEN_ISSUER` (padrão `core-zero-pam`).
- `aud`: string ou array de strings contendo `CORE_ZERO_TOKEN_AUDIENCE` (padrão `core-zero-financial-core`).
- `sub`: obrigatório; em `role=player`, deve ser idêntico ao `owner_id` da carteira operada.
- `role`: exatamente `"player"`, `"service"` ou `"admin"`.
- `exp` / `iat`: obrigatórios; tolerância de relógio de `30s`.

## 3. Matriz de Autorização e Isolamento BOLA/IDOR

| Papel (`role`) | Carteiras de Jogador | Contas de Sistema (`system:house`, `system:fees`) | Rotas Admin (`/v1/grants`, `/v1/reconciliations`, `/v1/transactions/*/reverse`, `/v1/reservations/expire`, `/v1/audit-events`, `/v1/outbox-events`, `/metrics`) |
|---|---|---|---|
| `player` | Apenas onde `owner_id == sub` (leitura, criação, débito, reserva, captura, liberação) | Proibido debitar (`403`) | Bloqueado (`403`) |
| `service` (PAM / Game Engine) | Todas as carteiras de jogadores | Proibido debitar diretamente (`403`) | Bloqueado (`403`) |
| `admin` | Todas as carteiras | Permitido conforme regras contábeis | Permitido (`200`/`201`) |

Regras anti-replay BOLA:

- Em `Transfer`, `Reserve`, `CaptureReservation` e `ReleaseReservation`, atores `player` têm a propriedade da carteira de origem validada **antes** da consulta à chave de idempotência. Tentar reutilizar a `Idempotency-Key` de outro jogador retorna `403 forbidden`.
- `system:mint` nunca pode ser alvo de `Transfer` ou `Reserve` (`403 forbidden`).

## 4. Invariantes Contábeis e Idempotência

- **Créditos inteiros fictícios (`int64`)**: zero ponto flutuante (`float32`/`float64`), zero valor monetário real. Toda operação exige `amount > 0` e preserva `SUM(DEBIT) == SUM(CREDIT)`.
- **Idempotência obrigatória**: todo `POST` mutável exige cabeçalho `Idempotency-Key` não vazio.
  - Mesma `(operation, Idempotency-Key)` + mesmo payload canônico -> retorna resultado persistido com cabeçalho HTTP `Idempotent-Replay: true`.
  - Mesma chave + payload diferente -> `409 Conflict` (`code: "idempotency_conflict"`).
  - Operação em curso -> `409 Conflict` (`code: "idempotency_in_progress"`).

## 5. Endpoints HTTP, Payloads e Códigos de Status

### Saúde e Contrato
- `GET /healthz` -> `200 {"status":"ok"}`
- `GET /readyz` -> `200 {"status":"ready","postgres":"up","redis":"up|degraded|disabled"}` ou `503` se PostgreSQL indisponível
- `GET /openapi.yaml` -> `200` YAML OpenAPI 3.1.0

### Ciclo de Vida da Carteira (PAM -> Core)
1. **Criar carteira**: `POST /v1/wallets` (`Idempotency-Key` obrigatório) -> `201 Wallet`
   ```json
   { "owner_id": "player-1001", "currency": "FUN", "metadata": { "source": "pam" } }
   ```
   - `409 wallet_already_exists` se `(owner_id, currency)` já existir; `403 forbidden` se `role=player` e `owner_id != sub`.
2. **Conceder créditos iniciais/faucet (Admin)**: `POST /v1/grants` (`AdminAPIKey` ou JWT `admin`) -> `201 Transaction`
   ```json
   { "wallet_id": "<uuid>", "amount": 10000, "reference_id": "grant-001", "description": "Faucet inicial" }
   ```
   - Debita `system:mint` (ASSET credit/debit conforme contabilidade) e credita a carteira do jogador em transação dupla balanceada.
3. **Consultar carteira**:
   - `GET /v1/wallets/{wallet_id}` -> `200 Wallet` (`403` para outro `player`, `404` se inexistente)
   - `GET /v1/owners/{owner_id}/wallet?currency=FUN` -> `200 Wallet`
4. **Histórico paginado**:
   - `GET /v1/wallets/{wallet_id}/entries?cursor=<int64>&limit=<1..200>` -> `200 {"items":[...],"next_cursor":...,"has_more":bool}`

### Fluxo Two-Phase de Jogo (Game Engine -> Core)
1. **Reservar fundos (Aposta / Hold)**: `POST /v1/reservations` (`Idempotency-Key` obrigatório) -> `201 Reservation`
   ```json
   {
     "source_wallet_id": "<player-wallet-uuid>",
     "destination_wallet_id": "<house-wallet-uuid>",
     "amount": 500,
     "currency": "FUN",
     "reference_id": "bet-round-9001",
     "ttl_seconds": 300
   }
   ```
   - Move `available_balance -= 500` e `reserved_balance += 500`. `ttl_seconds` válido: `0..86400` (padrão `300`).
2. **Capturar reserva (Liquidação total ou parcial)**: `POST /v1/reservations/{reservation_id}/capture` (`Idempotency-Key` obrigatório) -> `200 Reservation`
   ```json
   { "amount": 300, "description": "Liquidação parcial rodada 9001" }
   ```
   - Consome `reserved_balance`, credita `destination_wallet_id` pelo valor capturado e devolve `reserved_amount - captured_amount` para `available_balance`, gerando `LedgerTransaction` imutável.
   - Sem `amount` (ou corpo vazio `{}`): captura o valor integral reservado.
3. **Liberar reserva (Cancelamento de aposta)**: `POST /v1/reservations/{reservation_id}/release` (`Idempotency-Key` obrigatório) -> `200 Reservation`
   ```json
   { "reason": "Rodada cancelada antes do início" }
   ```
   - Devolve integralmente `reserved_balance` -> `available_balance`.
4. **Expiração automática / manual**: worker interno a cada `2s` (lote `100`) ou `POST /v1/reservations/expire` (`admin`) expira reservas `PENDING` com `expires_at <= now()`.

### Transferências, Estornos e Auditoria
- `POST /v1/transfers` (`Idempotency-Key`) -> `201 Transaction`: transferência atômica `from_wallet_id -> to_wallet_id`.
- `GET /v1/reservations/{reservation_id}` e `GET /v1/transactions/{transaction_id}` -> `200` (`403` se `player` não for participante).
- `POST /v1/transactions/{transaction_id}/reverse` (`admin`, `Idempotency-Key`) -> `201 Transaction` compensatória imutável (`409` se já estornada ou for estorno).
- `POST /v1/reconciliations`, `GET /v1/reconciliations`, `GET /v1/audit-events`, `GET /v1/outbox-events`, `GET /metrics` (`admin`).

## 6. Mapeamento de Erros HTTP

| HTTP | Significado | Exemplos de `code` |
|---|---|---|
| `400` | Entrada ou JSON inválido, `amount <= 0`, moeda divergente, `Idempotency-Key` ausente | `invalid_input`, `invalid_amount`, `idempotency_key_required` |
| `401` | API key ou JWT ausente, malformado, expirado, assinatura inválida ou `alg` não permitido | `unauthorized` |
| `403` | Violação de papel (`admin`) ou propriedade (`player` acessando outro `owner_id`) | `forbidden` |
| `404` | Carteira, reserva ou transação inexistente | `wallet_not_found`, `reservation_not_found`, `transaction_not_found` |
| `409` | Conflito de idempotência, carteira duplicada, reserva já resolvida/expirada, conta congelada | `idempotency_conflict`, `wallet_already_exists`, `reservation_not_pending` |
| `422` | Regra financeira violada (saldo insuficiente, desbalanceamento, overflow `int64`) | `insufficient_funds`, `unbalanced_entries`, `integer_overflow` |
| `503` | PostgreSQL indisponível em `/readyz` | `unavailable` |

## 7. Eventos Transactional Outbox

Persistidos na mesma transação ACID em `outbox_events` (`status` inicial `PENDING`):
- `wallet.created`
- `ledger.transaction.posted` (inclui grants, transfers, captures e reversals)
- `wallet.reservation.created`
- `wallet.reservation.captured`
- `wallet.reservation.released`
- `wallet.reservation.expired`
