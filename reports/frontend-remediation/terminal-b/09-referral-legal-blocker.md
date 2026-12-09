# Bloqueio Jurídico de Indicações / Bônus Condicionado (`TB-MED-002`)

- **Estado:** `BLOCKED_LEGAL_REVIEW` (sem implementação financeira ou promocional).
- **Decisão aplicada:** conforme restrição explícita de governança (`REAL_MONEY_ENABLED = FALSE`), não foi criado fluxo de convite recompensado nem bônus de R$ 10 condicionado a depósito no Player ou Backoffice.
- **Rastreabilidade registrada na UI:** adicionado painel dedicado em `apps/backoffice/src/app/backoffice/catalog/page.tsx` (`Commits 7a9eedd4` / `c7be81c6`) com badge vermelho `BLOCKED_LEGAL_REVIEW` documentando que o requisito comercial `"Programa de Indicações / Bônus de R$ 10 condicionado a depósito"` aguarda parecer jurídico formal antes de qualquer modelagem técnica.
- **Validado em Playwright:** `hasReferralLegalBlock: true` na página `/backoffice/catalog` (`screenshots/08-backoffice-catalog.png`).
