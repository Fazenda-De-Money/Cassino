# Contrato de Integração — Terminal 2 ↔ Player Frontend (`apps/player/` — Terminal 3)

- **Consumidor autorizado:** Terminal 3 (`apps/player/`, porta proposta `http://127.0.0.1:3002`).
- **Fronteira de responsabilidade:** O Terminal 2 expõe exclusivamente contratos HTTP/JSON, matemática imutável (`BlindMath`), verificação criptográfica e relatórios estatísticos. A UI, animações e **Game Rendering SDK** (PixiJS v8 / acessibilidade) residem integralmente no Terminal 3, sem duplicação de código visual no Terminal 2.
- **Moeda experimental:** `FCRED` (`100` minor units = `1.00` crédito fictício; `REAL_MONEY_ENABLED = FALSE`).

## 1. Catálogo de Serviços e Portas Loopback

| Serviço | Base URL | Papel | Restrições |
| --- | --- | --- | --- |
| Game Engine (estável) | `http://127.0.0.1:8081` | Sessões, rotação de seeds, execução de rodadas (`POST /v1/rounds`), `GET /v1/rounds/{id}/player-view` | Não quebrar contratos existentes; auth por `X-Session-Token` + opcional/obrigatório `Authorization: Bearer` JWT (`Financial Core`). |
| Simulation Report Service (isolado) | `http://127.0.0.1:8181` | Catálogo público, distribuições declaradas, relatórios de simulação, exportação CSV/JSON/JSONL, `POST /v1/verify` | Somente-leitura/stateless; CORS liberado apenas para `http://127.0.0.1:3002`; zero acesso a WAL ou sementes ativas. |
| Financial Core (T1) | `http://127.0.0.1:8080` | Carteiras `FCRED` e reservas Two-Phase | Fonte de verdade contábil (`available_balance` / `reserved_balance`). |

## 2. Endpoints e Contratos Consumidos pelo Player Frontend

1. **Catálogo de modelos e `RenderHints`:**
   - `GET http://127.0.0.1:8181/v1/models` e `GET /v1/models/{model_id}` (também `GET :8081/v1/models`).
   - Retorna `PublicModelView` (`experimental_only: true`, `spec_digest`, `param_schema` em allowlist, `possible_outcomes`, `modes` com RTP/EV/variância e `render_hints` declarativos como `renderer_kind`, `reels`, `faces`, `pockets`).
   - Schema: [`model-catalog.schema.json`](../../contracts/schemas/model-catalog.schema.json) · Fixture: [`models-catalog.fixture.json`](../../contracts/fixtures/models-catalog.fixture.json).
2. **Probabilidades declaradas e CDF analítica:**
   - `GET http://127.0.0.1:8181/v1/models/{model_id}/distribution` retorna `declared_distribution` (espaço amostral, probabilidade atômica racional e soma da paytable) e `paytable_cdf`.
3. **Execução e visão segura de rodada (`PlayerView` / `STRIP_SECRETS`):**
   - Estados oficiais: `CREATED -> RESERVED -> OUTCOME_GENERATED -> SETTLED`, `CANCELLED` (pré-sorteio) ou `RECONCILIATION_REQUIRED`.
   - `GET http://127.0.0.1:8081/v1/rounds/{round_id}/player-view` (headers `X-Session-ID` + `X-Session-Token` e `Bearer` JWT quando ativo) retorna `PlayerRoundView`, omitindo por construção `reservation_id`, `params_digest`, `seed_id`, `last_error` e qualquer semente não revelada.
   - Schema: [`player-round-view.schema.json`](../../contracts/schemas/player-round-view.schema.json) · Fixture: [`player-round-view.fixture.json`](../../contracts/fixtures/player-round-view.fixture.json).
4. **Relatórios estatísticos e exportação:**
   - `GET http://127.0.0.1:8181/v1/simulations` lista experimentos; `GET /v1/simulations/{experiment_id}` retorna `run_metadata` + métricas (`observed_rtp`, `quantiles`, `empirical_cdf`, `tail_risk.cvar_*`, `etl_*`, `chisquare`, `analysis_limitations`).
   - `GET http://127.0.0.1:8181/v1/simulations/{experiment_id}/export?format=json|csv|jsonl` exporta relatórios.
   - Schema: [`simulation-report.schema.json`](../../contracts/schemas/simulation-report.schema.json) · Fixture: [`simulation-report.fixture.json`](../../contracts/fixtures/simulation-report.fixture.json).
5. **Verificação independente pós-rotação:**
   - Após `POST :8081/v1/sessions/{session_id}/rotate-seed` revelar `revealed_server_seed`, o frontend envia todos os campos públicos + `server_seed_hex` para `POST :8181/v1/verify` (ou `:8081/v1/verify`) e recebe o relatório de verificação independente.
   - Schema: [`verification.schema.json`](../../contracts/schemas/verification.schema.json) · Fixture: [`verification.fixture.json`](../../contracts/fixtures/verification.fixture.json).
6. **Vetores cruzados determinísticos (testes de contrato T3):**
   - [`go_python_test_vectors.json`](../../contracts/fixtures/go_python_test_vectors.json) contém `models_metadata` + 16 vetores + 7 casos negativos para validação automatizada de paridade.

## 3. Invariantes de Segurança para o Terminal 3

- O frontend jamais envia nem calcula resultado, multiplicador ou payout no cliente (`SanitizeGameIntent` bloqueia campos injetados com `400`).
- Nenhuma tela exibe aprovação estatística como certificação criptográfica; o `certification_disclaimer` deve acompanhar visões de simulação.
- A revogação explícita no logout do jogador utiliza `DELETE http://127.0.0.1:8081/v1/sessions/{session_id}` (ou revogação administrativa pelo PAM).
