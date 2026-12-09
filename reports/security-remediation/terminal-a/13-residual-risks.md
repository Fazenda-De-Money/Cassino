# 13 — Registro de Riscos Residuais e Bloqueios

Esta remediação local **não** aprova promoção automática para produção. Os riscos abaixo permanecem abertos após o último commit de remediação e exigem decisão do proprietário ou execução em etapas posteriores:

## 1. Itens Contidos (`CONTAINED` — Exigem Ação Definitiva em Janela Próxima)

1. **`AUDIT-A-CRIT-001`, `002`, `003`, `009` & `NT-008` (`services/pgsoft-h5`):** o serviço está fora de rotas, menus, `.dockerignore` e com fail-closed em runtime, mas o diretório e seus assets permanecem em disco. Recomendação: remover definitivamente `services/pgsoft-h5` mediante aprovação explícita do proprietário.
2. **`AUDIT-A-CRIT-004` (`server.key` no histórico Git):** chaves removidas do working tree e protegidas por `.gitignore`, porém permanecem nos commits históricos (`2aeca27f32`, `48ba2a7630`). Recomendação: revogar o par certificado e avaliar `git filter-repo` coordenado.
3. **`AUDIT-A-CRIT-008` (Arcade Crash):** isolado com HTTP `410` no backend e banner no frontend; reintrodução do jogo exige implementação provably fair exclusiva no Game Engine Go (`:8081`).
4. **`AUDIT-A-HIGH-009` (`admin-risk-store.ts`):** rota `/api/admin/risk` removida, porém configurações de fallback locais ainda residem em JSON até adoção de `Catalog V1` assinado.

## 2. Itens Parcialmente Corrigidos (`PARTIALLY_FIXED`), Bloqueados (`BLOCKED`) e Não Iniciados (`NOT_STARTED`)

- **`AUDIT-A-HIGH-004` (`PARTIALLY_FIXED`):** runtime rejeita senhas `cz-fc-*-local-scram` quando hardened e `common.sh` gera aleatórias em novo provisionamento; bancos existentes devem receber `ALTER ROLE` manual (migrations `000004`/`000008` preservadas para integridade de checksum).
- **`AUDIT-A-HIGH-008` (`PARTIALLY_FIXED`):** diagnóstico e isolamento lógico documentados em `08-balance-source-inventory.md`; unificação contábil real fica para fase dedicada sem dinheiro real.
- **`AUDIT-A-MED-001` (`PARTIALLY_FIXED`):** `frame-src 'self'` e HSTS em produção aplicados; remoção completa de `'unsafe-inline'` exige nonces SSR em Next.js App Router.
- **`AUDIT-A-MED-004` (`PARTIALLY_FIXED`):** `HEALTHCHECK`, binário `migrate` e build do Backoffice adicionados (`0` achados Trivy config); falta fixar digests `@sha256` das imagens base `golang:1.26-alpine`/`alpine:3.21`/`postgres:17-alpine`/`redis:7-alpine` após pull em registry alvo.
- **`AUDIT-A-MED-005` (`BLOCKED` — `BLOCKED_LEGAL_REVIEW`):** recompensa de indicação (`R$ 10`) condicionada a depósito mantida integralmente bloqueada sem ligação a carteira.
- **`AUDIT-A-MED-006` (`NOT_STARTED`):** criptografia SQLite PAM em repouso, retenção e anonimização LGPD cross-store dependem de onda Onda 2.
- **`AUDIT-A-MED-008` (`NOT_STARTED`):** camada Zero Trust / VPN / mTLS e WebAuthn no proxy administrativo CAIS dependem de infraestrutura de edge.
- **`AUDIT-A-LOW-001`..`004`:** `--max-warnings=0` Player (`44` warnings `<img />`), `3` testes live FC no Backoffice, rate limiting na borda HTTP/Go e alinhamento documental `15A.3` seguem abertos ou parciais (`LOW-004`).
- **Ferramentas ausentes (`AUDIT-A-NT-001`, `002`, `003`, `005`):** executar `osv-scanner`, `zaproxy`, `CodeQL` e `squawk` no pipeline CI/staging.
