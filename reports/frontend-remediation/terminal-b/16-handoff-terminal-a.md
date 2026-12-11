# Handoff para Terminal A / Segurança / T1–T2

O Terminal B concluiu todas as remediações de frontend e previews visuais isolados do Backoffice dentro da branch `fix/mission-frontend-02-consolidation` (`c7be81c6`) sem modificar nenhum arquivo de propriedade do Terminal A.

## Pendências Dependentes do Terminal A / Infra / Jurídico

1. **Remoção/bloqueio efetivo de `/admin`, `/api/admin/risk`, `/jogos/pg`, `/api/pg/launch` e `services/pgsoft-h5` (`TB-CRIT-001`, `TB-CRIT-004`, `TB-CRIT-005`)**:
   - Já mitigado na branch paralela `security/mission-01-critical-remediation` (`Cassino-security-01`). Coordenar merge/rebasing preservando `apps/player/src/config/navigation.ts` (removendo `href: "/jogos/pg"` após merge do Terminal A para então remover `| "/jogos/pg"` de `shell-contracts.ts`).
2. **Unificação de fontes de saldo (`TB-HIGH-003`)**:
   - Conectar o `WalletHeader` e `/api/wallet` a fonte única FCRED autorizada entre Financial Core, PAM e Game Engine; remover fallback `10000 USD` em `stake-rgs-engine.ts`.
3. **Seed CLI & Fail-fast de Secrets (`TB-HIGH-007`)**:
   - Corrigir imports `@/db` em `apps/backoffice/src/db/seed*.ts` para execução direta via Node CLI sem Next.js e validar presença de `IGC_JWT_SECRET` no startup.
4. **Hardening CSP (`TB-HIGH-008`) & SMTP (`TB-LOW-001`)**:
   - Adoção de nonces CSP dinâmicos em `next.config.ts`, `Strict-Transport-Security` no proxy CAIS/Cloudflare e provedor transacional para `/recover`.
5. **Parecer Jurídico (`TB-MED-002`)**:
   - Decisão formal sobre programa de indicações / bônus de R$ 10 (atualmente mantido como `BLOCKED_LEGAL_REVIEW`).
6. **SAST / DAST Completo (`TB-NT-001`, `TB-NT-002`)**:
   - Executar `semgrep` e `zaproxy` baseline em ambiente com os respectivos CLIs instalados antes de homologação aberta.
