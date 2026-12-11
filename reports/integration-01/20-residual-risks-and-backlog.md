# 20 — Riscos residuais e backlog

| ID | Sev. | Dono | Ação |
|---|---|---|---|
| INT-MED-01 | MEDIUM | Terminal A | Minimização LGPD no payload da API administrativa |
| INT-MED-02 | MEDIUM | Terminal A / dono do repo | Tratar valores históricos como comprometidos (runbook 09-credential-rotation-runbook.md) |
| INT-MED-05 | MEDIUM | Terminal B + jurídico | Ocultar cards ou mostrar estado indisponível enquanto licença/bundle não forem validados |
| INT-PERF-01 | MEDIUM | Terminal B | Ler searchParams no Server Component e passar categoria por prop |
| INT-LOW-02 | LOW | Terminal A | poweredByHeader: false |
| INT-LOW-03 | LOW | Terminal A | CSP com nonce |
| INT-LOW-04 | LOW | Terminal B | Ocultar do catálogo ou rotular como indisponível |
| INT-LOW-05 | LOW | Terminal A | Remover escopo morto |
| INT-LOW-06 | LOW | Terminal A / release | Versionar lockfile |
| INT-DOC-01 | INFO | Terminal A | — |
| INT-NT-01 | INFO | Terminal A | Rodar em ambiente com as ferramentas |

## Herdados e ainda abertos
1. `/api/services/health` expõe topologia sem sessão (AUDIT-A-HIGH-001). Aceito só em loopback.
2. O histórico Git contém chaves privadas PG Soft (AUDIT-A-CRIT-004). Requer decisão do dono.
3. Indicações/Bônus R$ 10: LEGAL_BLOCKED.
4. Os 10 JPGs PG Soft continuam rastreados, com licença não validada.
5. Aviador: comparação de hash não constant-time no cliente (F02B-SAST-001).

> Não aprovado para produção. Nenhum deploy no CAIS.
