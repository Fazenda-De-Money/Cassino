# 04 — Perfil Operacional do Antivírus (`ClamAV 1.5.5`)

- **Perfil selecionado e implementado:** `ASYNC_QUEUE_ON_DEMAND_CLAMSCAN_WITH_CONCURRENCY_1_FAIL_CLOSED`.
- **Classificação:** `IMPLEMENTED_LOCAL` e `VERIFIED_LOCAL` com motor real ClamAV `1.5.5`.

## 1. Comparação Medida de Consumo de Memória (`clamav-ops.json`)

| Modo Executado | Base de Assinaturas | Idle RSS | Pico RSS Observado | Duração da Análise |
|---|---|---|---|---|
| `clamscan` sob demanda (fila assíncrona) | 3,64M assinaturas (banco completo) | `0 MB` | `1.000,7 MB` (transiente) | `7.348 ms` |
| `clamd-slim` residente (`IGC_AV_SCANNER_ADDR`) | 355,9K assinaturas (slim) | `654,7 MB` | `656,0 MB` (`VmHWM`) | Contínuo enquanto ativo |

- **Por que o perfil assíncrono sob demanda foi adotado:** Neste host de `13,76 GB` com `~3,6 GB` livres entre múltiplos stacks, manter `clamd` residente consome `~655 MB` constantes em repouso. A fila assíncrona com `concurrencyLimit = 1` mantém consumo `0 MB` em repouso e aplica trava de memória antes de spawnar `clamscan`.

## 2. Controles Implementados e Fail-Closed

- **Upload em fila (`POST /api/v1/pam/support/tickets/[id]/attachments`):**
  - Sob `IGC_AV_SCAN_MODE=async_queue`, valida MIME, tamanho e magic bytes, grava em disco `0600` com `av_status = 'PENDING_SCAN'` (HTTP `201`) e não libera download até `CLEAN`.
  - Requisições de download enquanto `PENDING_SCAN`, `SCANNING`, `SCAN_FAILED`, `INFECTED` ou `QUARANTINED` retornam **HTTP `423 Locked`**.
- **Worker FIFO (`apps/backoffice/src/lib/support/av-queue-worker.ts`):**
  - Concorrência estritamente limitada a `1` execução por vez.
  - Verifica `/proc/meminfo` (`MemAvailable >= IGC_AV_MIN_FREE_MEM_MB`, padrão `350 MB`); se insuficiente ou scanner ausente, aborta/mantém arquivo bloqueado (`SCAN_FAILED` / quarentena `423`).
  - `scanBufferWithClamscan` utiliza `execFile` sem shell, grava temporário `0600` removido em `finally` e aplica timeout (`execFileAsync`).
  - Preferência configurável para `clamd` INSTREAM com fallback automático para `clamscan` quando `clamd` estiver parado (`support-player-service.ts`).
- **Endpoint operacional RBAC (`GET/POST /api/v1/admin/support/av-queue`):** protegido por permissão `support:attachments:moderate` + mTLS.

## 3. Evidências Ao Vivo (`verify-clamav-ops.mjs` — `CLAMAV_OPS_OK`)

| Cenário Executado | Resultado Observado |
|---|---|
| Upload limpo em `async_queue` | Estado inicial `PENDING_SCAN`, download pré-análise = `423` |
| Papel `FINANCE` chamando `/api/v1/admin/support/av-queue` | Bloqueado com `403` |
| Drenagem via `clamscan` (1 PNG válido + 1 PDF com EICAR em `stream`) | `processed=2`, `clean=1`, `infected=1` |
| Download arquivo limpo / EICAR pós-análise | Limpo = `200`; EICAR = `423` e removido do disco (`true`) |
| Reinício de `clamd-slim` + drenagem de 2º upload limpo | `processed=1`, `clean=1`, download `200`, `clamd` desligado ao término |
