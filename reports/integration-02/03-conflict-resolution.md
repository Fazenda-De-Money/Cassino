# 03 — Estratégia de integração e resolução de conflitos

## Estratégia
- **Base operacional:** `SECURITY-RC-02` (`02915d79`). A branch `integration/mission-02-consolidated` foi criada a partir desse HEAD.
- **Incorporação:** `git merge --no-ff --no-commit 08a94bfd` (FUNCTIONAL-03), com revisão semântica antes do commit `0af4bf50`.
- **Não usados:** `--ours`, `--theirs`, rebase, cherry-pick ou `origin/main`. O PR #64 não foi incorporado. As branches congeladas não foram alteradas.

## Ancestralidade
| Verificação | Resultado |
|---|---|
| `f5c91e94` ancestral de A (`02915d79`) | sim |
| `f5c91e94` ancestral de B (`08a94bfd`) | sim |
| `0faae93a` (CODE_HEAD de A) ancestral de A | sim |
| `merge-base(A,B)` | `f5c91e94` |
| Commits de A / B sobre a base | 12 / 8 |
| Arquivos alterados por A / B | 70 / 63 |
| Arquivos alterados por ambos | **0** |

## Conflitos
- **Textuais:** 0 (merge automático).
- **Semânticos revisados:** 4, todos resolvidos sem edição.

| # | Ponto | Risco | Verificação | Decisão |
|---|---|---|---|---|
| SC-01 | `login/page.tsx` deixou de ler `next`/`reason` no servidor | open redirect | `EmeraldEntranceScene` continua aplicando `resolveSafeRedirectPath(next, "/wallet")` no client | mantido (B) |
| SC-02 | `CanonicalFrame`/`state.tsx` sem `Suspense` global | bailout SSR / regressão de sessão | `useSearchParams` só em `LabUrlSync`, dentro de `<Suspense fallback={null}>`; `resetIdentitySession` de A intacto (`session-query.ts:125`) | mantido (A+B) |
| SC-03 | Catálogo do Player vs catálogo admin | título bloqueado exibido como disponível | 15 = 15 rotas `AVAILABLE_DEMO`; 8 linhas bloqueadas idênticas (relatório 09) | sem divergência |
| SC-04 | Arquivos sensíveis (`next.config`, `/api/**`, auth, migrations, `services/**`, saldo) | sobrescrita da segurança de A | `git diff 02915d79 0af4bf50` não toca nenhum desses arquivos | A preservado |

- **Observação:** o handoff de B cita o head `ef9fe9c5`; o head congelado `08a94bfd` acrescenta só documentação (42 arquivos, inclusive 7,1 MB de PNG em `reports/functional-03`).

## Commits próprios
| Commit | Escopo | Linhas |
|---|---|---|
| `0af4bf50` | merge (documentado à parte) | — |
| `2be7a398` | fix F03-OPS-01: bootstrap estrutural | +192/−73 |
| `63b73639` | provisionamento admin + testes | +272/−1 |
| `3b49185e` | fix Player: corpo de `/api/auth/me` sem sessão cancelado | +30/−4 |
| `d7abfbd1` | fix Player: preferências privadas por identidade | +118/−14 |
| `d0fcc37f` | fix Player: vínculo observa a sessão (corrige React #418 introduzido por `d7abfbd1`) | +2/−1 |
