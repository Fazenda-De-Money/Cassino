# Inventário de Limpeza de Terminologia Técnica (`TB-MED-005`)

## Critério Aplicado

- **Removido da interface do usuário:** jargão técnico interno desnecessário (`CORE_ZERO`, `EventBook`, `Fixture`, `SDK`, rótulos `"Sintético"` em telas visíveis ao jogador).
- **Preservado obrigatoriamente:** identificação inequívoca do ambiente de homologação com créditos virtuais **FCRED** e ausência de dinheiro real / depósitos / saques reais.

## Alterações Aplicadas

- `apps/player/src/components/account/ProfileSection.tsx`: `"Usuário @"` -> `"Identificador @"`.
- `apps/player/src/components/account/SupportSection.tsx`: `"e-mail sintético de homologação"` -> `"e-mail válido de testes"`.
- `apps/player/src/app/verification/page.tsx`:
  - `"Elegibilidade & Risco PAM (Sintético)"` -> `"Elegibilidade e Verificação da Conta"`.
  - `"Submeter Nova Avaliação Sintética"` -> `"Submeter Nova Verificação de Conta"`.
  - `"Validação sintética recusada"` -> `"Verificação recusada"`.
- Removidas páginas duplicadas legadas (`/profile`, `/settings`, `/security`, `/history`, `/help`) e componentes antigos (`EmeraldHomeShowcase`, `InformativeBanner`, etc.) onde residia parte substancial dos banners internos.

## Varredura Playwright Pós-Remediação

- Verificado o texto renderizado de `/account`, `/account/security`, `/account/notifications`, `/account/preferences`, `/account/profile`, `/account/support`, `/favorites`, `/recent`, `/wallet`, `/wallet/deposit` e `/verification`: `hasTechnicalNoise: false` em todas as 11 rotas para `EventBook`, `SYNTHETIC_FIXTURE` e `CATALOG_V1`.
- Rotas internas de laboratório (`/simulation`, `/diagnostics`, `/mobile-shell-preview`) preservadas com aviso técnico explícito por serem superfícies de inspeção técnica.
