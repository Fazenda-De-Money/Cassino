# 04 — Alinhamento da Central da Conta, Segurança e PostgreSQL (Missão 20A)

> Preserva integralmente autenticação, PAM, RBAC, sessões e o PostgreSQL 17 do Terminal 1. Nenhuma alteração de banco, schema, SDK ou ledger faz parte desta missão.

---

## 1. Estrutura Editorial da Central da Conta (`/account`)

Mesma linguagem visual da galeria (fundo `#0B1411`, superfícies `#10241B` / `#12211C`, bordas `#315748`, alvos `>= 44 px`), sem estética de painel técnico nem métricas simuladas:

1. **Dados pessoais (`profile`):** exibe e edita apenas campos suportados pela API (`displayName`, `locale`), com validação imediata, feedback e rollback automático em erro. Proibido PII real em homologação (apenas identidade sintética).
2. **Segurança (`security`):** exibe status de autenticação, proteção MFA e sessões ativas reais/sintéticas, com ação real de revogação de sessão secundária confirmada via endpoint.
3. **Histórico (`history`):** lista eventos reais de acesso e demonstração com filtro por tipo e paginação estável. Proibido exibir transações monetárias fictícias como dinheiro real.
4. **Preferências (`preferences`):** controle de idioma (`pt-BR`), áudio (`Desligado por padrão` — som somente por ação explícita do usuário) e `Movimento reduzido` (aplicado imediatamente no DOM via `data-reduced-motion`).
5. **Privacidade (`privacy`):** alterna notificações de segurança e consentimentos de homologação com persistência real.
6. **Uso responsável (`responsible-use`):** configuração de lembrete de pausa e limite de tempo de sessão sintética, sem linguagem persuasiva.
7. **Suporte (`support`):** orientações objetivas de homologação privada, canais internos e acesso restrito de revisão técnica (`/art-audit`).
- **Notificações (`/account/notifications`):** inbox ligada ao sininho do header com contagem exata de não lidas.
- **Sair (`logout`):** encerra a sessão sintética via `POST /api/account/logout`, confirma estado desconectado e oferece entrada controlada apenas para identidade sintética autorizada.

---

## 2. Preservação de Infraestrutura e Contratos

| Camada | Estado na Missão 20A | Regra de controle |
| --- | --- | --- |
| **PostgreSQL 17 (`5432`/`5436`) e `migrations/`** | Intacto (`0` modificações) | `git diff d349964 -- migrations/ sql/ scripts/db/ deploy/` vazio |
| **Ledger, Wallet e RNG (`internal/ledger`, `internal/api`)** | Intacto (`0` modificações) | `go test ./internal/...` continua verde sem edição |
| **Backoffice / Admin** | Build, domínio e sessão separados | Nenhuma rota administrativa misturada no Player editorial |
| **Cookies e transporte (produção T3/T1)** | HttpOnly, host-only, CSRF, rate limit, SCRAM/TLS | Preview 20A usa estritamente identidades sintéticas locais + headers CSP/nosniff/DENY |
| **Segredos e dados** | Zero tokens, chaves ou senhas reais em código ou manifests | Verificação obrigatória via `gitleaks` antes de fechar cada lote |
