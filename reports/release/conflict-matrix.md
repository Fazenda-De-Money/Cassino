# Matriz de Conflitos, `git merge-tree` & Repositórios — `CORE_ZERO`

- **Divergência de raízes:** `core-zero-financial-core` (`77f32f7`) vs `core-zero` (`b41235f`) — históricos mantidos separados.
- **Worktrees ativas:** 6 | **Equivalentes patch-id:** 0 | **PRs incompletas:** 14

## Análise Não-Destrutiva `git merge-tree` (`core-zero`)

| Par | Refs | Merge Limpo? | Arquivos Conflitantes |
| --- | --- | --- | --- |
| T2 × T3 | `19f6fed` / `33f0361` | SIM | — |
| T2 × T4 | `19f6fed` / `362177d` | NÃO | AGENTS.md |
| T3 × T4 | `33f0361` / `362177d` | SIM | — |

## Sobreposição por Categoria de Arquivo Compartilhado

| Categoria | Arquivo | Terminais | Risco | Plano de Integração |
| --- | --- | --- | --- | --- |
| `gitignore` | `.gitignore` | T2, T4 | MEDIUM | Arquivo compartilhado na raiz do monorepo editado por múltiplos terminais; mesclar aditivamente no merge final. |
| `agents_md` | `AGENTS.md` | T2, T4 | MEDIUM | Arquivo compartilhado na raiz do monorepo editado por múltiplos terminais; mesclar aditivamente no merge final. |
