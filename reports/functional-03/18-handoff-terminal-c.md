# 18 — Handoff para Terminal C (Pós-FUNCTIONAL-03)

- **Branch / Head:** `fix/mission-functional-03-integrated-review` (`ef9fe9c5bb5b73c274e7dea60de6da722a355c56`)
- **Base Original:** `INTEGRATION-RC-01` (`f5c91e94637cdd6d29ff5966aaabcda9ed969ec4`)
- **Worktree:** `/home/curto-circuito/Documentos/DEV/Cassino-functional-03`

## Commits de Código Realizados (Sem Tocar Segurança Terminal A)
```text
ef9fe9c5 perf(catalog): otimiza logo/símbolo da barra e prioridade eager acima da dobra
07199a0c perf(auth): elimina bailout SSR em login/register/recover e unifica backdrop com picture
09d265a0 perf(player): elimina bailout de SSR via searchParams e otimiza mídia inicial de Home e Catálogo
4baccd8c fix(catalog): remove jogos arcade com iframe 404 e crash quarentenado do catálogo ativo
```

## Compatibilidade com `SECURITY-02` e `INTEGRATION-01`
- **Zero alterações** em rotas de autenticação core, RBAC, CSRF, CSP (`next.config.ts`), migrations, `/api/users`, `/api/admin/*`, `services/**`, `wallet-service.ts`, `balance-read-contract.ts` ou `/api/play/arcade`.
- Gate `/design-lab = 404` em produção (`b0feef0c`) e quarentenas (`/jogos/pg`, `crash`, `/admin`) integralmente preservados.
- **Pendência para coordenar com Terminal A antes de build de produção real:** separar `DEFAULT_ROLE_PERMISSIONS` de `IGC_ALLOW_SYNTHETIC_SEED` (`F03-OPS-01`).

## Previews Ativos para Inspeção Local
- Player: `http://127.0.0.1:3722/`
- Backoffice: `http://127.0.0.1:3723/login`
- Review Hub (efêmero, fora do repo): `http://127.0.0.1:3724/`
