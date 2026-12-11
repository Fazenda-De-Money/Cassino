# 06 — Reconciliação RBAC (`111` vs `39` Permissões / `142` Grants)

- **Status:** **`RECONCILED_ZERO_LOSS`**
- **Explicação exata:** INTEGRATION-RC-02 contou 111 grants (pares role:permission na matriz V1 de 27 permissões), não 111 strings de permissão únicas. Bootstrap V2 adicionou +12 permissões distintas (+31 grants), totalizando 39 permissões e 142 grants sem perda alguma.

| Métrica | Valor Real |
|---|---:|
| Permissões distintas V1 (`INTEGRATION-RC-02`) | `27` |
| Soma de grants `(role, permission)` V1 | `111` |
| Permissões adicionadas no Bootstrap V2 | `+12` |
| Grants adicionados no Bootstrap V2 | `+31` |
| **Total vivo (`pam.db`)** | **`39` permissões / `142` grants** |
| Grants V1 preservados após V2 | `111/111` |
| Revogação maker-checker preservada no upgrade `v1 -> v2` | `true` |

- **Distribuição por role:** `PLAYER=4`, `SUPPORT=13`, `FINANCIAL_ANALYST=10`, `SECURITY_ANALYST=15`, `COMPLIANCE=28`, `ADMIN=35`, `SUPER_ADMIN=37`.
