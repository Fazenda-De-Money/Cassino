# 03 — Antivírus para Anexos de Suporte (`ClamAV INSTREAM`)

- **Commits:** `70805a3f` (integração `INSTREAM` + quarentena) e `5da8e4ce` (daemon local + suíte).
- **Implementação:**
  - `apps/backoffice/src/lib/support/av-scanner.ts`: protocolo `zPING\0` / `zINSTREAM\0` sobre `node:net`, loopback obrigatório (`AV_NON_LOOPBACK_FORBIDDEN`), fail-closed `SCAN_FAILED` em erro/timeout.
  - `apps/backoffice/src/lib/support/file-storage.ts` & `support-player-service.ts`: ciclo explícito `PENDING_SCAN` -> `SCANNING` -> `CLEAN` (`RELEASED`) | `INFECTED` (`QUARANTINED`, arquivo apagado do disco via `deletePrivateFile`) | `SCAN_FAILED` (`QUARANTINED`, HTTP `423`).
  - `apps/backoffice/src/app/api/v1/admin/support/tickets/[id]/attachments/[attachmentId]/scan/route.ts`: reprocessamento administrativo (`admin:support:read`), bloqueado com `409` se marcado `INFECTED`.
  - `scripts/ops/local-clamd.mjs`: daemon `zPING\0`/`zINSTREAM\0` local (`127.0.0.1:18687`) com assinatura padrão de teste **EICAR** (zero malware real).

## Cenários Validados (`support-av-scanning.test.ts` + E2E `:4222/:18687`)

1. Rejeição de scanner fora de loopback (`AV_NON_LOOPBACK_FORBIDDEN`).
2. PNG válido -> `CLEAN` + `RELEASED` -> download `200`.
3. Assinatura EICAR em PDF válido -> `INFECTED` + `QUARANTINED` -> HTTP `423` + arquivo removido do disco + re-scan bloqueado (`409`).
4. Tipo incompatível (SVG) -> `400`; acima de `5 MB` -> `413`; validação MIME/magic bytes mantida.
5. Timeout do scanner -> `SCAN_FAILED` + `QUARANTINED` (`423`).
6. Scanner indisponível -> fail-closed `423`; recuperação com re-scan admin -> `CLEAN` (`200`).
7. Acesso cross-user (`player.beta`) -> `404`.
8. Download admin sem permissão (`finance`) -> `403`.
- **Bloqueio de pacote externo:** binários `clamd`/`clamscan` não instalados; substituídos pelo daemon local compatível com protocolo `INSTREAM`.
