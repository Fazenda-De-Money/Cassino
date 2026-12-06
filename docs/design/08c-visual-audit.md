# Auditoria Visual Real & Matriz de Ownership — Missão 08C

Inspeção ao vivo das aplicações integradas (`http://player.localhost:3402` e `http://admin.localhost:3410`) via Playwright em `1440x900`, `1920x1080`, `768x1024`, `360x800`, `390x844` e `430x932`.

## 1. Classificação das Rotas Existentes

| Aplicação / Rota | Classificação | Decisão Resumida |
| --- | --- | --- |
| Player `/` (Home) | **REFINE** | Remover dots falsos no Hero, select duplicado, faixa duplicada de modelos e deformação no tablet; unificar moldura dos cards. |
| Player `/catalog` | **REFINE** | Alinhar cards sem quebra de título pelo badge, remover ruído técnico, trocar `Moeda`->`Binomial` e criar `CatalogCardSkeleton`. |
| Player `/simulation/[model]` | **KEEP** | Consolida 4 palcos T4 `07D` + SDK `0.2.0` sob CSP estrita com SVG fallback. |
| Player `/simulation` (Estúdio) | **REFINE** | Manter gráficos CVaR/ETL e filtros 09B; suavizar jargão do alerta mantendo transparência e `X-Core-Zero-Data-Source`. |
| Player `/wallet`, `/history`, `/verification` | **REFINE** | Manter dados reais/honestos (`FCRED`); limpar IPs/jargão PAM nos subtítulos visíveis de `/wallet`. |
| Player `/login`, `/register`, `/recover`, `/profile`, `/security`, `/settings`, `/help`, `/storybook` | **KEEP** | Identidade Esmeralda e fluxos reais já consistentes e WCAG AA. |
| Player `/mobile-shell-preview*` | **KEEP** | Rotas de referência do T4 preservadas isoladamente (`0` alterações nesta rodada). |
| Admin `:3410` (`/login`, `/recover`, `/backoffice/*`) | **REFINE** | Preservar identidade Slate isolada; corrigir porta dinâmica no card de saúde e `min-w-0` no grid das tabelas de `/backoffice`. |

## 2. Os 15 Problemas Visuais Identificados na Versão Integrada (`a69e661`)

1. **Colisão no Hero mobile (`390x844`):** os 3 dots decorativos falsos de carrossel em `EmeraldHeroBanner.tsx` sobrepunham o botão `Conhecer Regras`.
2. **Controles redundantes na Home:** dois `<select>` (`Por Categoria` + `Por Dinâmica`) duplicavam os botões de filtro rápido logo abaixo.
3. **Cards da Home sem moldura unificada:** `ModelCard` renderizava imagem solta + texto sem borda/elevação de superfície, destoando de `/catalog`.
4. **Deformação em tablet (`768x1024`):** card `Roleta Europeia` ficava em `span` largo isolado (`~3.4:1`) sobre 3 cards estreitos.
5. **Seção duplicada `#categorias` na Home:** 4 botões abaixo da vitrine apenas repetiam os 4 modelos já mostrados acima.
6. **Quebra do título no mobile (`360x800`/`390x844`):** `Ver todos` quebrava em duas linhas ao lado de `(4 modelos)`.
7. **Quebra de alinhamento em `/catalog`:** `ConnectivityBadge` longo empurrava o `<h2>` de `Máquina de Símbolos 3x1` para uma linha extra desigual.
8. **Taxonomia incoerente:** aba `Moeda` em `/catalog` divergia de `Binomial` usado na Home e nos metadados dos cards.
9. **Ruído técnico e `backdrop-blur` em `/catalog`:** ícone `Sparkles`, banner citando `CATALOG_V1` direto na vitrine e `backdrop-blur-sm` nas badges sobre foto.
10. **Loading state genérico:** `Skeleton className="h-96"` em `/catalog` não espelhava o layout real de imagem + texto + ações.
11. **Link fundido e contraste de tokens:** `Dado D6 & Cara ou Coroa` agrupados em 1 link em `EmeraldFooter.tsx` + faixa regulatória branca dura no tema dark + tab ativa verde chapada sem respiro.
12. **Copy técnica na Wallet e Estúdio:** subtítulo citando `server-side`/`127.0.0.1:8080` em `/wallet` e título `"Zero fabricação estatística"` em `/simulation`.
13. **Portas desatualizadas/overflow no Admin (`:3410`):** probe mostrava label `:3002` mesmo ligado a `:3402` e `Alertas Recentes` sofria recorte à direita sem `min-w-0`.
14. **WebGL PixiJS travado antes da `07D`:** Roleta/Cilindros exibiam banner de fallback antes da consolidação do SDK `0.2.0` e vetores `PIXI.Graphics`.
15. **Documentação `DESIGN.md` desatualizada:** `docs/player/DESIGN.md` ainda descrevia tokens antigos (`IBM Plex Sans` / ciano-petróleo) em desacordo com `globals.css` (`Ubuntu Sans` / Esmeralda).

## 3. Ownership T3 vs T4 (Missão 08C)

- **Propriedade T3 (editada nesta missão):** `docs/design/DESIGN.md`, `apps/player/src/app/globals.css`, `DesktopHeader.tsx`, `DesktopNavigation.tsx`, `EmeraldFooter.tsx`, `EmeraldHeroBanner.tsx`, `EmeraldHomeShowcase.tsx`, `/catalog`, `/wallet`, `/simulation` (Estúdio) e `apps/backoffice/**`.
- **Propriedade T4 (intocada nesta etapa visual):** `MobileHeader.tsx`, `MobileDrawer.tsx`, `MobileFilterSheet.tsx`, `MobileSafeArea.tsx`, formulários mobile e renderização interna dos 4 palcos (`models/*`) após a consolidação `07D`.
