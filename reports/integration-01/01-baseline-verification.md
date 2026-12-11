# 01 — Verificação dos Release Candidates

| Ref | SHA | Verificação |
|---|---|---|
| COMMON_BASE | c6b7db0b3414933137c28aac3dc6052730ab8311 | merge-base(A,B) = merge-base(A,main) = merge-base(B,main) |
| SECURITY_HEAD | b66d913a0ceb0678e7ae94f10c86a3d499374b82 | 30 commits à frente da base; não modificado |
| FRONTEND_HEAD | e13471340640a5134dbfa0fd7c4551008504bd00 | 25 commits à frente da base; não modificado |
| origin/main | 82436a1bda4f53d0a3a48de274c94b8b98b30fa0 | base + 1 (PR #64) — **excluído** |

## Commit excluído
- `82436a1b feat(player): design aprovado vira o Player oficial — voltar canônico dos jogos, carteira no header e depósito visual (#64)`.
- Motivo: `MAIN_MERGE=FALSE`, PR #64 fora do escopo e reintroduz `/jogos/pg` na navegação.

## Regras respeitadas
- Nenhum `git pull`, nenhuma alteração nas branches A/B, nenhum push.
- Worktrees de A e B e servidores existentes não foram tocados.
