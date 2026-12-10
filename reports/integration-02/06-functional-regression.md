# 06 — Regressão funcional e visual

| Área | Evidência | Resultado |
|---|---|---|
| 10 viewports × 6 páginas (`/`, `/catalog`, `/login`, `/account`, `/wallet`, `/favorites`) | `evidence/viewports-axe.json` | 60/60: 0 overflow, 0 violações axe sérias/críticas (WCAG 2.1 AA), 0 erros de página |
| Fluxos E2E (cadastro, login com `next` validado, preferências, logout, troca de conta, sessão expirada, Backoffice MFA, navegação canônica, favoritos, recentes, rotas bloqueadas) | `evidence/e2e-fullstack.json` + 5 vídeos | 28/28 |
| Identidade Esmeralda, 3 variantes oficiais de marca (`logo-nav`, `simbolo-nav`, `simbolo`), header canônico, WalletHeader, ChipPreloader, Favoritos, Recentes, Minha conta, Configurações, Catálogo e nav mobile | screenshots `vp-*`, `wallet-*`, `20-jogo-aberto`, `12-favoritos`, `13-recentes`, `10-catalogo` | preservados, sem redesign |
| Nomes acessíveis (saldo, avatar/menu) | axe + testes unitários | OK |
| Estados de erro (carteira indisponível/erro, rota bloqueada, 404 do BO) | relatórios 07 e 09, E2E-18/22 | OK |
| Troca de identidade × preferências privadas | `evidence/identity-switch-preferences.json` | corrigido (A→B não vaza; A recupera) |

- **Ajuste de teste (sem afrouxar a asserção):** o E2E-19 passou a aguardar o shell canônico, que agora aparece depois do ChipPreloader oficial (~350 ms), em vez de checá-lo no instante da troca de URL.
