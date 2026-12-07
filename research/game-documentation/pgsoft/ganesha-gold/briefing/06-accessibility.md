# 06 — Acessibilidade e Ergonomia: Ganesha Gold

## Operação por Teclado e Toque (Pilar Motor)
- **Atalho de teclado (PC):** Pressionar `<Space>` inicia um giro na aposta atual; manter `<Space>` pressionado continua girando até soltar, evitando cliques repetitivos `[DOCUMENTADO — p. 8]`.
- **Área ampla de parada:** Durante o giro, tocar no botão `SPIN` ou em qualquer ponto da área do jogo interrompe os cilindros `[DOCUMENTADO — p. 8]`.
- **Lacunas motoras/navegação:** Suporte a `Tab`/`Enter`, indicador de foco por teclado, atributos `ARIA` e atalhos para menus: `[NÃO DOCUMENTADO]`.

## Ergonomia Mobile e Salvaguardas (Pilar Cognitivo)
- **Alcance unilateral:** Botões primários (`<-`, `Spin Options`, `SPIN` central, `Bet`, `≡`) concentram-se na zona do polegar (`~77%–94%`) no formato `19.5:9` `[DOCUMENTADO — p. 3, 5]` / `[INFERIDO]`.
- **Telemetria persistente:** Mesmo durante overlays como `SUPER MEGA WIN` (`p. 3`), o rodapé mantém visíveis `Balance`, `Win` e `REMAINING FREE SPIN: N` `[DOCUMENTADO — p. 3, 6]`.
- **Limites configuráveis no Auto Spin:** Parada automática quando o saldo diminuir por X, aumentar por Y, ou quando um único ganho ultrapassar Z; botão `STOP` mostra giros restantes (`98`) `[DOCUMENTADO — p. 8]`.
- **Transparência do bônus:** Barra visual sob Ganesha mostra claramente o progresso para os `3 Wilds`, o próximo multiplicador (`x4..x20`) e o estado terminal `MAX` `[DOCUMENTADO — p. 6]`.

## Contraste e Redundância Semântica (Pilar Visual)
- **Símbolos especiais rotulados:** `Wild` e `Scatter` incluem texto legível integrado à arte, evitando confusão com símbolos de pagamento alto `[DOCUMENTADO — p. 5, 7]`.
- **Símbolos baixos (`A, K, Q, J`):** Compartilham a mesma paleta quente vermelho/ouro, dependendo da silhueta tipográfica distinta de cada letra para diferenciação `[DOCUMENTADO — p. 7]` / `[INFERIDO]`.
- **Contraste no dock inferior:** Fundo preto sólido oferece alto contraste para `Balance €1,000.00`, `Win €0.00` e `REMAINING FREE SPIN: N` `[DOCUMENTADO — p. 3, 5, 6]` / `[INFERIDO]`.

## Áudio, Movimento e Recomendações CORE_ZERO
- **Controle de áudio:** Botão `SOUND` alterna áudio `ON`/`OFF` no menu de configurações `[DOCUMENTADO — p. 8]`.
- **Lacunas documentais:** `prefers-reduced-motion` (atenuação de mandala pulsante/brilhos), legendas de áudio, modo alto contraste e alvos mínimos `>= 44×44 px`: `[NÃO DOCUMENTADO]`.
- **Diretriz para player local (`CORE_ZERO`):** Recomenda-se área de toque `>= 44 px` nos ícones do dock compacto (`Spin Options`, `Bet`, `≡`), adição de `aria-label` nos controles e diferenciação cromática auxiliar nos símbolos baixos se adaptado `[INFERIDO]`.
