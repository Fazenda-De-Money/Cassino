# 19 — Reconciliação de achados (44 A + 24 B + 10 B-02B)

## Terminal A (44)
- Os status de A foram preservados (15 FIXED_VERIFIED, 14 PARTIALLY_FIXED, 5 CONTAINED, 5 NOT_TESTED, 4 FALSE_POSITIVE_CONFIRMED, 1 BLOCKED).
- A integração não reverteu nenhum controle de A. Os itens re-verificados em runtime estão em 08, 09 e 12.
- Os NOT_TESTED de A que viraram evidência aqui:

| Verificação | Evidência |
|---|---|
| Live FC | 3/3 |
| Backup-restore | md5 idêntico |
| E2E com stack real | 28/28 |

## Terminal B (24, `terminal-b/findings-remediation.json`)
- Os 5 itens "DELEGATED_TERMINAL_A" foram resolvidos pelo merge com A: admin/risk, PG Soft, chaves, CSRF e senha.
- Os PARTIAL de B (TB-HIGH-003, TB-HIGH-008, TB-MED-006) seguem com B. A cobertura funcional deles está no E2E (13).

## Terminal B 02B (10)
| ID | Resolução |
|---|---|
| F02B-SEC-001 | RESOLVED_BY_MERGE (/admin e /api/admin/risk = 404) |
| F02B-SEC-002 | RESOLVED_BY_MERGE (services/pgsoft-h5 ausente; /api/pg/launch = 410) |
| F02B-INT-001 | FIXED_VERIFIED 658b1b34 |
| F02B-INT-002 | FIXED_VERIFIED 2e56bed8 |
| F02B-INT-003 | RESOLVED (merge automático correto; PR #64 excluída) |
| F02B-PERF-001 | OPEN → INT-PERF-01 (home 3,2 s; catálogo 4,9 s) |
| F02B-QA-001 | NOT_TESTED (ZAP indisponível) → INT-NT-01 |
| F02B-QA-002 | FIXED_VERIFIED → INT-MED-04 (3/3) |
| F02B-SAST-001 | OPEN (Aviador, pré-existente) |
| F02B-PROD-001 | LEGAL_BLOCKED (mantido) |

## Novos (INTEGRATION-01)
- Detalhes em `findings-integrated.json` → `integration_findings`.
