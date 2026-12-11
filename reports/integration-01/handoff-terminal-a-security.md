# Handoff → Terminal A (segurança)

Branch `integration/mission-01-security-frontend`. Os controles de A foram preservados e verificados em runtime (relatórios 08, 09, 12 e 18).

## Corrigido na integração (revisar)
1. `ca5ecf7c`: `rotate-passwords` agora cobre `cz_fc_monitor` (INT-HIGH-01). Defina `CZ_FC_MONITOR_PASSWORD` nos ambientes já provisionados.
2. `b8ee671c`: fixture do teste live do FC com os escopos reais. Nenhuma asserção mudou; 3/3 passam.
3. `cd9202c0`: placeholders no doc PG Soft. **Rotacione/trate como comprometidos** os valores históricos de `DB_PASSWORD` e `API_SECRET`.
4. `fc7051f8`: um logout com 403 não apaga mais os cookies.

## Pendências de A
1. INT-MED-01: minimizar o e-mail no payload `GET /api/v1/admin/users`.
2. INT-LOW-02 e INT-LOW-03: `poweredByHeader: false` e CSP com nonce.
3. INT-LOW-05: remover o escopo morto `ledger:admin` de `client.ts:166`.
4. INT-LOW-06: versionar o `pnpm-lock.yaml` do Backoffice.
5. INT-NT-01: rodar semgrep, OSV, CodeQL e ZAP onde houver as ferramentas. Atualizar a linha 16 da matriz (INT-DOC-01).
