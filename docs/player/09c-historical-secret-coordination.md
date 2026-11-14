# Coordenação de Segurança Histórica (Seção 13 — Gitleaks / Histórico Git)

**Referência Cruzada:** `core-zero-t04-payments/docs/security/secret-history-audit-08b.md` (Auditoria Terminal 4, Missão 08B).

## Estado Observado na Worktree Terminal 3 (`HEAD`)

1. **Working Tree Limpa de Segredos:** o histórico recente do Terminal 3 (`dbd3e0d` e posteriores) já sanitizou demonstrações antigas em `apps/backoffice/README.md` e `apps/backoffice/src/app/login/page.tsx` para placeholders não secretos ou variáveis injetadas em tempo de execução.
2. **Passivo Histórico Identificado pelo T4:** commits anteriores a `dbd3e0d` permanecem no grafo local sob classificação `BLOCKED_HISTORICAL_SECRET` (junto aos achados equivalentes em T1, T2 e T4). Nenhuma string literal ou credencial foi reproduzida neste registro.

## Conformidade com Política `LOCAL_ONLY` da Missão 09C

- Conforme regra estrita de imutabilidade desta fase (`squash` e `git filter-repo` / `git rebase -i` proibidos durante o desenvolvimento local), **o histórico de commits não foi reescrito na Missão 09C**.
- **Gate Obrigatório Antes de Publicação Remota Futura (Owner):**
  1. Rotacionar preventivamente qualquer credencial/seed de desenvolvimento local associada aos commits pré-`dbd3e0d`.
  2. Executar `git filter-repo` coordenado pelo dono entre os 4 terminais para expurgar o passivo histórico pré-sanitização antes de habilitar `git push` ou abertura de PRs remotas.
  3. Reexecutar `gitleaks detect` em todo o repositório histórico após a limpeza final autorizada.
