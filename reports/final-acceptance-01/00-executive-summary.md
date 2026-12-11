# 00 — Sumário Executivo (`FINAL-ACCEPTANCE-01`)

- **Branch:** `release/final-acceptance-01`
- **Base (`HOMOLOGATION-OPS-01`):** `5acba9d448b7b6424c2a68ccc50c53567102cdbf`
- **Código (`CODE_HEAD`):** `c6bcecb2a7802b9675998ec777a00d1e89acea56` (correção de acessibilidade `aria-label` em 3 seletores de `/backoffice/rewards`)
- **Escopo:** `REAL_MONEY_ENABLED=false`, loopback exclusivo `127.0.0.1`, zero envio externo, instância compartilhada `:5438` preservada intocada.
- **Veredito:** **`LOCAL_ACCEPTANCE_WITH_LIMITATIONS`** (**`NOT_APPROVED_FOR_PRODUCTION`**)

## Principais Avanços Comprovados

1. **Dependências reais locais em vez de emuladores:**
   - **SMTP:** `Mailpit v1.34.1` real (`REAL_LOCAL_SMTP_VERIFIED`) entregando e-mail real em `127.0.0.1:18695/:18696`.
   - **Antivírus:** `ClamAV 1.5.5` real (`REAL_ENGINE_VERIFIED`) com `3.642.942` assinaturas (`main.cvd`, `daily.cvd`, `bytecode.cvd`) no `clamscan` + daemon `clamd` TCP (`daily+bytecode`, `355.915` assinaturas, `~647 MB` RSS) detectando EICAR em objeto PDF `stream` (`INFECTED -> 423`) e falhando fechado (`SCAN_FAILED -> 423`) offline.
2. **Scanners anteriormente pendentes executados:** `Squawk 2.75.0`, `pg_prove 3.36` (TAP SQL) e `OWASP ZAP 2.17.1` executados localmente; apenas `CodeQL` permanece `NOT_EXECUTED` (licença proprietária e orçamento de RAM).
3. **Inventário unificado e aceite visual:** Reconciliados os `426` controles históricos vs `36` fluxos e auditadas todas as `23` superfícies (`35` páginas nos 3 viewports). Corrigida 1 violação crítica `axe-core` (`select-name` em `/backoffice/rewards`), atingindo `0` violações críticas/sérias, `0` overflows e `0` erros de hidratação.
4. **Estabilidade prolongada e regressão:** Soak `k6` de `180s` (`8` VUs, `8754` reqs, taxa de erro `0`, recuperação Redis comprovada) + `28/28` suítes Backoffice (incl. live Financial Core) + `64/64` suítes Player + `15/15` demos e `15/15` bloqueios.
