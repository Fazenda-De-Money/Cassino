# Coordenação de Direção Artística T3 ↔ T4 — CORE_ZERO (Correção Visual 04B.1)

**Status:** **AGUARDANDO APROVAÇÃO VISUAL DO PROPRIETÁRIO**  
**Implementação definitiva em `apps/player/src/`:** **SUSPENSA** (nenhum arquivo de produção modificado após `1110ece`).  
**Protótipo local interativo:** `http://127.0.0.1:4175/` (somente loopback).

---

## 1. Reexame dos 41 Screenshots Mobile (`7bet.lt`)

A releitura das 41 capturas em `core-zero-research/7bet-reference/mobile/screenshots/` revelou os pontos ergonômicos que funcionam no celular e os defeitos que não podem migrar para o CORE_ZERO:

| Aspecto auditado (`7bet.lt`) | O que funcionou (evoluído nas 3 propostas) | O que foi corrigido / descartado no CORE_ZERO |
| --- | --- | --- |
| **Topo mobile** | Header compacto de 56–60px com menu hambúrguer à esquerda e botões diretos à direita. | Removido aviso legal agressivo "21+" e FABs amarelos flutuantes que colidiam com filtros e cards. |
| **Faixa de categorias** | Trilho horizontal rolável logo abaixo do hero, com acesso por toque com o polegar. | Eliminada seta `>` sobreposta ao último ícone e corrigida a aba inclinada na Proposta C para manter alvo `>= 44px`. |
| **Busca e filtros** | Campo de busca de 48px + botão dedicado de filtros lado a lado, e sheet em tela inteira (`100dvh`). | Garantido `font-size: 16px` no input (anti-zoom iOS), checkboxes em linhas `48px` e rodapé sticky com `safe-area-inset-bottom`. |
| **Tablet (`768x1024`)** | Envelope mobile estendido sem barra lateral fixa desperdiçando espaço. | Em vez de esticar carrossel denso de cassino, adotou-se grade 2×2 ou 4 colunas equilibrada com 4 modelos protagonistas. |
| **Identidade e conteúdo** | Vitrine visual orientada às ilustrações de cada experiência. | Zero ativos proprietários copiados; zero texto de painel técnico/infraestrutura na interface. |

---

## 2. Matriz de Paridade Desktop (T3 `04A.1`) ↔ Mobile (T4 `04B.1`)

| Direção | Paleta Principal | Tipografia | Marca & Composição Mobile (`360–768px`) |
| --- | --- | --- | --- |
| **Proposta A · Esmeralda Clássica** | `#181a22` / `#222532` / `#2b2f40` · Acento `#16b364` (tinta `#07190f`) · Ouro `#e5b54d` | `Ubuntu Sans` + `Noto Sans` | Monograma `C0` (`corezero.` oculto abaixo de `376px` para dar ar em `360px`), hero `4:3` com scrim inferior, faixa horizontal esmeralda, destaque full-width + grade `2` colunas no mobile e `2×2` em `768x1024`. |
| **Proposta B · Atelier Obsidiana & Ouro** | `#0e0d11` / `#17151c` / `#211e28` · Acento `#d9b468` (tinta `#120f08`) | `Noto Serif Display` (`600` normal, **sem itálico**) + `Noto Sans` | Emblema `◆ CORE ZERO`, header translúcido único com blur, hero emoldurado `rounded-2xl`, chips pílula, **4 pôsteres `3:4`** (`2×2` em mobile e `4` colunas em `768x1024`). |
| **Proposta C · Arena Cobalto & Coral** | `#0d1220` / `#161e32` / `#202b46` · Acento `#c8283b` (texto `#ffffff`) · Ciano `#7dd3fc` | `URW Gothic` + `Noto Sans` | Emblema `◈ COREZERO`, aba diagonal cinética `skewX(-12deg)` acessível, busca cobalto, vitrine panorâmica `16:10` em `1` coluna no mobile e `2×2` em `768x1024`. |

---

## 3. Pontos de Alinhamento Enviados ao Terminal 3

1. **Monograma da Proposta A (`C0` em vez de `7c`):** na versão desktop do T3 a marca usa `7c`; recomendamos alinhar ambos os lados em `C0` para eliminar qualquer semelhança visual com `7bet`.
2. **Artes Hero dedicadas por orientação (`<picture>`):** os assets `hero-mobile-{a,b,c}.jpg` em `4:3` têm zona inferior escura reservada para leitura de títulos verticais no celular, complementando os `16:9` do T3 em `>= 1024px`.
3. **Ponto de transição responsivo inalterado (`1024px`):** `< 1024px` utiliza `MobileHeader` + `MobileDrawer` + `MobileFilterSheet`; `>= 1024px` entrega o controle integralmente à navegação horizontal do T3 (zero rail lateral).
4. **Camada de apresentação de simulação:** ao escolher uma das 3 propostas aprovadas pelo proprietário, T3 e T4 unificarão o `<SimulationPresentationModal />` / rota `/simular` respeitando a mesma direção artística.

---

## 4. Auditoria Automática Executada (Playwright + Axe-Core + Greps)

- **Capturas geradas (`20` PNGs em `screenshots/`):**
  - Portal comparativo: `portal-390x844.png`, `portal-768x1024.png`.
  - Propostas A, B e C em `360x800`, `390x844`, `430x932` e `768x1024` (`12` telas).
  - Estados interativos `390x844`: `drawer` aberto e `MobileFilterSheet` aberta para A, B e C (`6` telas).
- **Invariantes verificadas em todos os viewports:**
  - `0px` de overflow horizontal (`scrollWidth <= innerWidth`).
  - `0` alvos touch abaixo de `44×44px` (`48px` em hambúrguer, busca e filtros).
  - `font-size >= 16px` nos inputs de busca e meta viewport com zoom liberado (`viewport-fit=cover`).
  - **`0` violações WCAG 2.1 AA (`@axe-core/playwright`)** em todas as `20` medições (incluindo drawer e sheet).
  - `prefers-reduced-motion: reduce` (`<= 0.001s`), **zero hits P0** em `ui-anti-padroes-ia` e **zero termos de infraestrutura**.
