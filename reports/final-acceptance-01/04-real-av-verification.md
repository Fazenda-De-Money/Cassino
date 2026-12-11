# 04 — Verificação Antivírus Real (`ClamAV 1.5.5`)

- **Classificação:** **`REAL_ENGINE_VERIFIED`**
- **Engine:** `ClamAV 1.5.5/28207/Thu Dec 10 03:26:00 2026`
- **Bancos oficiais Cisco-Talos (`freshclam`):**
  - `main.cvd` v63 (`3.287.027` assinaturas, `16 Dec 2025`) — validado via `clamscan` completo (`3.642.942` assinaturas totais)
  - `daily.cvd` v28207 (`355.835` assinaturas, `10 Dec 2026`) + `bytecode.cvd` v339 (`80` assinaturas, `11 Sep 2025`) — daemon `clamd` TCP `127.0.0.1:18697` (`355.915` assinaturas, `~647 MB` RSS; opção slim adotada devido ao orçamento de RAM do host enquanto outros stacks estão preservados; `clamd` fica desligado fora da janela AV mantendo quarentena fail-closed).

## Matriz de Cenários Verificados

| Cenário | Resultado Medido | Evidência |
|---|---|---|
| PNG válido (`clean.png`) | `CLEAN` / `RELEASED` -> download HTTP `200` | Upload + GET autenticado |
| PDF válido com EICAR em `stream` | `INFECTED` (`Eicar-Signature FOUND`) -> HTTP `423` | Removido do disco: `true` |
| Descoberta técnica no PDF | Comentário `% EICAR` não dispara no parser PDF do ClamAV; objeto `stream ... endstream` dispara assinatura real | Log `clamscan` e `clamd.log` |
| Arquivo `> 5 MB` | Rejeitado antes da gravação: HTTP `413` | BFF/PAM limit |
| Scanner indisponível (`clamd` parado) | `SCAN_FAILED` -> quarentena HTTP `423` (fail-closed) | Sem exposição de arquivo |
| Reanálise após subida do `clamd` | Re-scan admin -> `CLEAN`, download HTTP `200` | Estado atualizado |
| Cross-user / admin sem permissão | Cross-user HTTP `404` / Finance sem permissão HTTP `403` | Isolamento RBAC/identidade |
| Timeout | Simulado via socket inerte em `tests/integration/support-av-scanning.test.ts` | Suíte Vitest aprovada |
