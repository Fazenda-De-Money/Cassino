# Matriz de Conflitos e Divergências entre Terminais — `CORE_ZERO`

- **Divergência entre repositórios:** `core-zero-financial-core` (`77f32f7`) e `core-zero` (`b41235f`) possuem históricos separados (não mesclar automaticamente).
- **Commits compartilhados (mesmo SHA entre worktrees):** 0
- **Commits equivalentes via git patch-id:** 0
- **PRs com manifesto incompleto/branch ausente:** 0

## Sobreposição de Arquivos no Monorepo `core-zero`

| Arquivo | Terminais | Risco | Recomendação |
| --- | --- | --- | --- |
| `.gitignore` | T2, T4 | MEDIUM | Arquivo compartilhado na raiz do monorepo editado por múltiplos terminais; mesclar aditivamente no merge final. |
| `AGENTS.md` | T2, T4 | MEDIUM | Arquivo compartilhado na raiz do monorepo editado por múltiplos terminais; mesclar aditivamente no merge final. |
