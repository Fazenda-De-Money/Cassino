# 06 — Acessibilidade e Usabilidade: Sweet Bonanza®

## 1. Análise de Contraste e Legibilidade Visual
- **Página hospedeira:** Texto branco sobre fundo roxo-ameixa escuro (`#16041c` aprox.) assegura boa leitura para `Sweet Bonanza®`, descrição, `Que Esperar:` e `RTP: 96.48%` `[DOCUMENTADO — web]`, `[INFERIDO]` quanto aos hex exatos.
- **Modal Age-Gate `18+`:**
  - Cabeçalho laranja vibrante (`#ff800e` aprox.) com texto branco em negrito (`O conteúdo da Pragmatic Play é destinado a pessoas maiores de 18 anos`) `[DOCUMENTADO — web]`.
  - Corpo branco com texto escuro e botão pílula laranja (`Sim, sou maior de 18 anos`) + link laranja (`Não, leve-me de volta`) `[DOCUMENTADO — web]`.
  - *Alerta WCAG:* Texto branco sobre `#ff800e` e texto laranja sobre fundo branco ficam abaixo de `4.5:1` em texto normal, devendo ser escurecidos em implementações próprias `[INFERIDO]`.
- **Cena interna do jogo (splash em `slice-mobile-01`):** Fundo lilás translúcido da grade oferece bom contraste para banana amarela e coração vermelho, porém ameixas roxas e uvas azul-violeta têm menor separação tonal contra o fundo lilás sob scrim `[DOCUMENTADO — web]`, `[INFERIDO]`.

## 2. Evidências de Acessibilidade no DOM e Lacunas no Canvas
| Critério | Evidência Observada na Captura | Classificação |
| :--- | :--- | :--- |
| Alcance por teclado ao embed | `<iframe id="iframe" tabindex="0" ...>` permite foco via `Tab` | `[DOCUMENTADO — web]` (`rendered.html`) |
| Atributos ARIA na camada web | Acordeões CookieYes possuem `aria-expanded`, `aria-controls` e `aria-label` | `[DOCUMENTADO — web]` (`rendered.html`) |
| Controles externos nativos | `Voltar para Jogos` e `Tela Cheia` em HTML acessível fora do canvas | `[DOCUMENTADO — web]` |
| Navegação interna por teclado | Foco em `↻` e controles ativos de giro/aposta dentro do jogo | `[NÃO DOCUMENTADO]` |
| Leitores de tela / `aria-live` | Anúncio automático de cascatas, contagem `8–12+` e multiplicadores `2x`–`100x` | `[NÃO DOCUMENTADO]` |
| Preferência `prefers-reduced-motion` | Supressão de explosões de doces e quedas em cascata | `[NÃO DOCUMENTADO]` |
| Feedback não sonoro | Equivalentes visuais para efeitos sonoros de Scatter e multiplicador | `[NÃO DOCUMENTADO]` |

## 3. Carga Cognitiva, Daltonismo e Sobreposições
- **Diferenciação de frutas e doces (`6×5` = 30 células):** Frutas observadas (banana alongada, coração, ameixa arredondada com folha, cacho de uvas, maçã verde) possuem silhuetas distintas, auxiliando daltônicos `[DOCUMENTADO — web]`, `[INFERIDO]`.
- **Risco nas balas ocultas:** Caso existam múltiplos doces geométricos semelhantes nas linhas 4–5 (não visíveis na captura), exige-se contorno forte e forma única por item `[INFERIDO]`.
- **Localização pt-BR consistente:** A página `/br/` utiliza terminologia brasileira consistente (`Tela Cheia`, `Giros Grátis`, `rodilhos em cascata`, `Não, leve-me de volta`) `[DOCUMENTADO — web]`.
- **Sobreposição CookieYes mobile:** Em `slice-mobile-01`, o ícone circular laranja à esquerda encosta na faixa acima de `Que Esperar:`, reforçando necessidade de margem segura em mobile `[DOCUMENTADO — web]`.

## 4. Checklist Mínimo de Acessibilidade para CORE_ZERO
- Garantir contraste >= `4.5:1` entre frutas/doces roxos e o painel de fundo da grade `6×5` (usando halo claro ou borda nítida nos símbolos escuros) `[INFERIDO]`.
- Assegurar alvos táteis >= `44×44px` e espaçamento limpo entre controles de aposta e botão `SPIN` `[INFERIDO]`.
- Expor região `aria-live="polite"` anunciando cada etapa relevante (total de cascatas, soma dos multiplicadores e ganho final) `[INFERIDO]`.
- Implementar suporte a teclado (`Space`/`Enter` para girar, `Esc` para fechar modais), controle de mudo e respeito a `prefers-reduced-motion` `[INFERIDO]`.
- Exibir selo claro de ambiente demonstrativo (`REAL_MONEY_ENABLED = false`) e regras objetivas (`8–12+` iguais / `4–6` Scatters) com zoom até `200%` `[DOCUMENTADO — web]`, `[INFERIDO]`.

## 5. Refinamentos de Usabilidade para Implementação CORE_ZERO
- **Contraste em botões laranja:** Escurecer tons de CTA inspirados no modal `18+` (`#ff800e` → tom mais fechado ou texto escuro) para cumprir WCAG AA (`>= 4.5:1`) `[INFERIDO]`.
- **Diferenciação de links secundários:** Adicionar sublinhado ou borda visível ao link `Não, leve-me de volta` para não depender exclusivamente da cor laranja sobre branco `[DOCUMENTADO — web]`, `[INFERIDO]`.
- **Proteção contra oclusão flutuante:** Garantir que widgets de consentimento ou ajuda nunca sobreponham textos como `Que Esperar:` em larguras de `390px` (`slice-mobile-01`) `[DOCUMENTADO — web]`, `[INFERIDO]`.
- **Legibilidade dos multiplicadores (`2x`–`100x`):** Aplicar contorno escuro espesso e fonte sem serifa pesada nos números de multiplicador para destacar sobre fundo colorido Candy Land `[INFERIDO]`.
- **Trap de foco em modais:** Garantir `FocusTrap`, atributo `role="dialog"` / `aria-modal="true"` e fechamento via `Esc` em painéis de regras e confirmação etária `[INFERIDO]`.
- **Controle independente de áudio:** Separar mudo de música ambiente e efeitos de cascata/bônus, acessível via teclado e com ícone claro de estado `[INFERIDO]`.
- **Prevenção de fadiga visual:** Evitar saturação excessiva ou pisca-pisca contínuo nas frutas vencedoras antes da remoção; preferir escala suave + brilho controlado `[INFERIDO]`.
- **Ordem de leitura semântica:** Estruturar DOM auxiliar com título `Sweet Bonanza®`, saldo, aposta, resumo da última cascata e controles principais em ordem lógica `[INFERIDO]`.
- **Feedback de carregamento:** Exibir texto acessível (`Carregando palco...`) quando o estado inicial demorar a renderizar, evitando a tela escura silenciosa vista em `slice-desktop-01` `[DOCUMENTADO — web]`, `[INFERIDO]`.
- **Consistência de rótulos:** Manter `RTP: 96.48%` e termos `Giros Grátis` / `rodilhos em cascata` claros e sem siglas crípticas no painel de informações `[DOCUMENTADO — web]`, `[INFERIDO]`.
- **Sem temporizadores punitivos:** Não fechar banners de vitória ou resumo de `10 Giros Grátis` antes que o usuário consiga lê-los ou avançar manualmente `[INFERIDO]`.
- **Legibilidade da borda listrada:** Garantir que a textura rosa-e-branca estilo bengala doce ao redor da grade `6×5` não crie vibração visual nem distraia das frutas na coluna `1` e `6` `[DOCUMENTADO — web]`, `[INFERIDO]`.
- **Foco visível em controles externos:** Assegurar anel de foco (`outline` >= `2px`) nos botões `< Voltar para Jogos` e `Tela Cheia` em navegação por teclado `[DOCUMENTADO — web]`, `[INFERIDO]`.
- **Compatibilidade com leitores de tela no modal `18+`:** Anunciar claramente a exigência etária e manter `Sim, sou maior de 18 anos` como foco inicial lógico ao abrir o diálogo `[DOCUMENTADO — web]`, `[INFERIDO]`.
- **Separadores visuais nas frutas escuras:** Utilizar brilho sutil ou contorno claro ao redor de ameixas e uvas sobre o painel lilás translúcido para manter contraste adequado em telas com brilho reduzido `[DOCUMENTADO — web]`, `[INFERIDO]`.
