# Notas de Contract Testing (`Schemathesis`, `RESTler` e OpenAPI Stateful)

## 1. Avaliação das Ferramentas Pesquisadas

1. **Schemathesis (`schemathesis/schemathesis`, MIT):** Framework property-based para OpenAPI 3.x capaz de gerar casos stateful a partir de links e schemas JSON. Requer servidor HTTP alvo isolado e credenciais de teste para não gerar escrita arbitrária em bancos compartilhados. Ausente como binário fixo global; avaliado por compatibilidade de especificação OpenAPI 3.1.0 (`api/openapi.yaml` e `api/game-engine-openapi.yaml`).
2. **RESTler (`microsoft/restler-fuzzer`, MIT):** Fuzzer REST stateful com análise de dependências producer-consumer (`POST /v1/wallets` -> `POST /v1/grants` -> `POST /v1/transactions/{id}/reverse`). Exige compilação de gramática e sandbox estritamente isolado — **proibido** contra bancos ativos dos outros terminais.
3. **Suite Stateful em TypeScript (`tests/contracts/`):** Implementada localmente sem dependências externas, validando:
   - Existência, versão `3.1.0`, rotas canônicas, headers `Idempotency-Key` e `securitySchemes` nos OpenAPIs dos Terminais 1 e 2.
   - Fluxo stateful producer-consumer (`ensureWallet` -> `grant` -> `replay` idempotente -> `409` em payload divergente -> `getTransaction` -> `reverseTransaction` -> `getWalletByOwner = 0` -> `404` -> ausência de credencial admin).
   - Probe opcional exclusivamente read-only em `127.0.0.1:8080/readyz` sem escrita no banco PostgreSQL do Terminal 1.
