# 09 — Scanners de Segurança Pendentes e Delta

| Ferramenta | Status | Resultado Real |
|---|---|---|
| **`Squawk 2.75.0`** | **EXECUTED** | `Found 94 issues in 7 files (checked 10 source files)` (`.up.sql`) / `Find detailed examples and solutions for each rule at https://squawkhq.com/docs/rules — Found 156 issues in 15 files (checked 20 source files)` (todos `.sql`) |
| **`pg_prove 3.36`** | **`EXECUTED_TAP_SQL_WITHOUT_PGTAP_EXT`** | Exit `0` — `6/6` asserts TAP SQL em `corezero_fa_pgtap` descartável (sem extensão C `postgresql-pgtap` no `conda:postgresql 17.12`) |
| **`OWASP ZAP 2.17.1 Core`** | **EXECUTED (Passivo/Spider Loopback)** | Player (`131` URLs): `{"Medium":1,"Informational":1}` · Backoffice (`2` URLs): `{"Medium":1,"Informational":1}` |
| **`Gitleaks 8.30.1`** | **`PASS`** | `0` vazamentos novos em `5acba9d4..HEAD` (`125` históricos mantidos documentados sem rewrite) |
| **`CodeQL`** | **`NOT_EXECUTED`** | Licença proprietária do CLI GitHub CodeQL (GitHub CodeQL Terms) e requisito típico de 2-4 GB de RAM incompatível com o orçamento restante do host preservando stacks. |

## Alertas Passivos OWASP ZAP (Resumo)

- **Player (`:4322`):** `[Medium] CSP: style-src unsafe-inline (28x)`, `[Informational] Modern Web Application (6x)`
- **Backoffice (`:4323`):** `[Medium] CSP: style-src unsafe-inline (3x)`, `[Informational] Modern Web Application (3x)`
