# 06 — Central de Suporte (`SUPPORT_UX_STATUS = VERIFIED_LOCAL`)

- **Arquivos atualizados:** [player-services-client.ts](../../apps/player/src/lib/account/player-services-client.ts), [SupportTicketDetail.tsx](../../apps/player/src/components/account/SupportTicketDetail.tsx), [SupportSection.tsx](../../apps/player/src/components/account/SupportSection.tsx) e [AdminTicketDetailPanel.tsx](../../apps/backoffice/src/components/support/AdminTicketDetailPanel.tsx).
- **Melhorias implementadas:**
  - Mapeamento canônico PT-BR para os 6 estados de análise AV:
    - `PENDING_SCAN` -> **Aguardando análise**
    - `SCANNING` -> **Em análise**
    - `CLEAN` -> **Disponível**
    - `INFECTED` -> **Bloqueado**
    - `SCAN_FAILED` -> **Falha temporária**
    - `QUARANTINED` -> **Em quarentena**
  - Download de anexo na UI disponibilizado **somente** quando `scan_status === "CLEAN"`; anexos em quarentena permanecem visíveis com badge explicativo e bloqueio fail-closed preservado no backend (`HTTP 423` validado em `:4522`).
  - Histórico de transição de chamado traduzido de códigos crus para rótulos PT-BR (`SUPPORT_STATUS_LABELS`); busca da Central de Ajuda em `16 px` e link `Abrir novo chamado de suporte` com `min-h-11`.
