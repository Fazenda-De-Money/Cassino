# 01 — Verificação de baseline

| Item | Valor congelado | Verificação | Resultado |
|---|---|---|---|
| COMMON_BASE | `f5c91e94637cdd6d29ff5966aaabcda9ed969ec4` | ancestral de A e de B; `merge-base(A,B)` | OK |
| SECURITY_HEAD (A) | `02915d79b5d1c8e256712a95e68f6dfc0f5d38e7` | branch `security/mission-02-integrated-hardening`, worktree limpo | OK |
| A CODE_HEAD | `0faae93a0067561f81c681709b4a1f285236269b` | ancestral de A | OK |
| FUNCTIONAL_HEAD (B) | `08a94bfdcab0a9a2a03a40720384727ca7f5db72` | branch `fix/mission-functional-03-integrated-review`, worktree limpo | OK |
| Documentos A (8 exigidos) | `reports/security-02/` | presentes | OK |
| Documentos B (12 exigidos) | `reports/functional-03/` | presentes | OK |
| `origin/main` / PR #64 | — | não usados | OK |

## Ambiente
- Servidor legado `:3700`: já encerrado (PID 80483 ausente). Não foi reiniciado. A worktree `Cassino-design-lab` foi preservada.
- Portas preservadas e conferidas como ativas durante toda a missão: 3622, 3623, 3624, 3722, 3723, 3724 e 5438.
- Worktrees anteriores intactas, sem alteração nas branches congeladas.
- Nova worktree: `/home/curto-circuito/Documentos/DEV/Cassino-integration-02`, branch `integration/mission-02-consolidated`.
