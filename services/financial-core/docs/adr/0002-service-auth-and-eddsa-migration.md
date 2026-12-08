# ADR-0002: Autenticação de Serviços com Menor Privilégio e Migração para EdDSA

- **Status:** Aceito (Fase 1 implementada na Mission 09A + 09A.1)
- **Escopo:** Terminal 1 (`core-zero-financial-core`) e contratos de integração T2/T3/T4

## Contexto

Durante o levantamento da integração com o Terminal 2 (`core-zero-t02-game-engine/docs/integration/terminal-02-readiness.md`), observou-se que `FINANCIAL_CORE_PAYOUT_API_KEY` era configurada com uma chave equivalente a `admin` apenas para executar `POST /v1/transfers` debitando `system:house` em direção à carteira de jogadores (`OwnerPlayer`). Conceder `RoleAdmin` expunha desnecessariamente `/v1/grants`, `/v1/reconciliations`, `/v1/transactions/{id}/reverse`, `/v1/audit-events`, `/v1/outbox-events`, `/metrics` e qualquer transferência arbitrária.

Adicionalmente, `internal/auth/token.go` verificava JWTs HS256 com um único segredo estático (`CORE_ZERO_TOKEN_SECRET`), sem suporte a múltiplos `kid` para rotação zero-downtime.

## Decisão

1. **Perfil `RolePayoutService` (`payout_service`):**
   - Introduzida credencial dedicada `CORE_ZERO_PAYOUT_API_KEY` (e suporte à role `payout_service` em JWT).
   - No perímetro HTTP (`internal/api/server.go`), `RolePayoutService` é aceito **exclusivamente** em `POST /v1/transfers`, respondendo `403 Forbidden` em qualquer outra rota ou método.
   - No domínio (`internal/ledger/service.go` e `internal/ledger/batch_transfer.go`), `actor.Type == "payout_service"` só pode debitar `system:house` (`SystemHouseOwnerID`) para crédito exclusivo em carteiras `OwnerPlayer`. Qualquer outra combinação retorna `ErrUnauthorizedOwnership` (`403 Forbidden`).
   - Compatibilidade preservada: `RoleAdmin` continua autorizado a debitar `system:house` até que T2 migre para `CORE_ZERO_PAYOUT_API_KEY`.

2. **Rotação de Chaves JWT por `kid` + Caminho para EdDSA (`Ed25519`):**
   - **Fase 1 (implementada agora):** `CORE_ZERO_TOKEN_KEYS` aceita mapa `kid1=segredo1,kid2=segredo2` via `auth.ParseKeySet` e `Verifier` com seleção estrita por `hdr.Kid` (rejeitando `kid` desconhecido), preservando tokens legados sem `kid` enquanto `CORE_ZERO_TOKEN_SECRET` estiver presente.
   - **Fase 2 (próxima etapa coordenada com PAM / Terminal 4):** publicar JWKS Ed25519 (`alg="EdDSA"`), assinar no emissor PAM com chave privada assimétrica e verificar no Financial Core apenas com chaves públicas por `kid` (removendo segredo simétrico compartilhado).
   - **Fase 3 (rollout coordenado):** janela dual `HS256 + EdDSA` por `kid`, seguida da remoção de `HS256` após expiração máxima dos tokens ativos.

## Consequências

- **Positivas:** elimina superprivilégio administrativo na chave de payout sem quebrar clientes existentes; habilita rotação de segredo sem reiniciar todos os consumidores simultaneamente.
- **Negativas / Trade-offs:** fase 1 ainda utiliza HMAC simétrico para não quebrar emissores HS256 do PAM/T2; migração assimétrica completa depende de coordenação com Terminal 4.
