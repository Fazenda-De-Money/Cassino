# Padrões de Interação (20 Conceitos Consolidados)

1. **Affordance & Estados:** `idle`, `hover`, `pressed`, `active`, `selected`, `focused`, `disabled`, `loading`, `success`, `error`, `warning`.
2. **Origin-aware Animation:** dropdowns, popovers e menu complementar emergem visualmente do controle acionador (`transform-origin`).
3. **Progressive Disclosure:** Minha Conta, Segurança e Backoffice exibem o essencial primeiro e revelam opções avançadas sob demanda.
4. **Optimistic Update (restrito):** permitido somente em preferências visuais e favoritos demonstrativos com rollback; **proibido** em auth, MFA, RBAC, segurança e resultados.
5. **Combobox & Command Palette:** busca filtrável acessível por teclado (`↑/↓/Enter/Esc`) respeitando RBAC no Backoffice.
