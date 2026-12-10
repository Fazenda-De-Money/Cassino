# 13 — Governança de Recursos do Host e Guarda de Memória AV

## 1. Correção do Guarda de Memória AV (`AV_MEMORY_GUARD_STATUS = IMPLEMENTED_AND_VERIFIED_LOCAL`)

- Em `INFRA-PRIVATE-01`, o limite padrão `350 MB` ficava abaixo do pico transiente real do `clamscan` completo (`1.000,7 MB`).
- **Ajuste em [av-queue-worker.ts](../../apps/backoffice/src/lib/support/av-queue-worker.ts):**
  - `clamscan_ondemand` (padrão): exige `MemAvailable >= 1.450 MB` (`1.050 MB` pico estimado + `400 MB` reserva SO).
  - `clamd_resident` (`IGC_AV_PREFER_CLAMD=true`): exige `MemAvailable >= 400 MB`.
  - Concorrência permanece `1`, quarentena fail-closed (`HTTP 423`), testado sob indisponibilidade de memória em [av-queue-worker.test.ts](../../apps/backoffice/tests/integration/av-queue-worker.test.ts).

## 2. Inventário das Stacks Ativas e Recomendação (`HOST_RESOURCE_STATUS = INVENTORIED_WITH_RECOMMENDATIONS`)

- **Host:** `13.759 MB` RAM total; após subir `:4522–:4524` em paralelo às anteriores, `MemAvailable = 2.087 MB` (swap `2.047 MB` cheia).

| Stack / Serviço | Portas | PIDs Principais (Node/Next/PG) | Dependência / Worktree | Recomendação |
|---|---|---|---|---|
| `FINAL-ACCEPTANCE-01` | `4322–4324`, `15690`, `16690`, `18690–18691` | `1151937` (`219 MB`), `1162685` (`306 MB`), `1196953`, `1151825` | `Cassino-final-acceptance-01` (superada por `4422`/`4522`) | **Candidata segura a desligamento** (`~590 MB` RSS recuperáveis) |
| `INFRA-PRIVATE-01` | `4422–4424`, `14423`, `15790`, `16790`, `18790–18796` | `1248733` (`200 MB`), `1248725` (`206 MB`), `1248726` (`48 MB`), `1248653` | `Cassino-infra-private-01` (baseline anterior preservado) | **Candidata a desligamento após aceite da `4522–4524`** (`~520 MB` RSS) |
| `PRODUCT-POLISH-01` (atual) | `4522–4524`, `14523`, `15890`, `16890`, `18890–18896` | `1313654`, `1313647`, `1313648`, `1313574` | `Cassino-product-polish-01` | **Manter ativa** para homologação visual atual |
| PostgreSQL compartilhado | `5438` | `1273` | Instância compartilhada | **NUNCA interromper** sem janela formal (`OA-02`) |
| Projeto `patas-de-esperanca` | `5173`, `5174`, `3001`, `5432` | `1185058`, `1185103`, `1315316`, `1154053` | `/home/curto-circuito/Documentos/DEV/patas-de-esperanca` | **NUNCA interromper** (projeto independente ativo) |
