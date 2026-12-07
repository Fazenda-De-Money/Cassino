# 06 — Acessibilidade e Ergonomia: Pinata Wins

## Operação por Teclado e Toque (Pilar Motor)
- **Atalho de teclado (PC):** `<Space>` inicia o giro na aposta atual; manter `<Space>` pressionado executa giros contínuos até a tecla ser solta, reduzindo fadiga motora `[DOCUMENTADO — p. 11]`.
- **Área ampla de parada:** Tocar no botão `SPIN` ou em qualquer região da área do jogo durante a rotação interrompe os cilindros `[DOCUMENTADO — p. 11]`.
- **Lacunas motoras/navegação:** Suporte a navegação por `Tab`/`Enter`, indicador de foco por teclado, atributos `ARIA` e atalhos para menus: `[NÃO DOCUMENTADO]`.

## Ergonomia Mobile e Salvaguardas (Pilar Cognitivo)
- **Zona do polegar:** Controles principais (`TURBO`, `-`, `SPIN` central grande, `+`, `AUTO`, `=`) agrupam-se na base (`~81%–100%`), favorecendo uso unilateral em `19.5:9` `[DOCUMENTADO — p. 5, 9]` / `[INFERIDO]`.
- **Confirmação em dois passos (`Feature Buy`):** Tocar em `Feature Buy` não debita imediatamente; abre diálogo com custo explícito (`COST 450.00`), texto explicativo e botões distintos `Cancel` (vermelho) e `Start` (verde) `[DOCUMENTADO — p. 9]`.
- **Travas no Auto Spin:** Parada automática configurável se o saldo cair por X, subir por Y, ou se um ganho único exceder Z; botão `STOP` exibe giros restantes (`98`) `[DOCUMENTADO — p. 11]`.
- **Transparência do bônus:** `Remaining Free Spin: N` e o multiplicador sobre a Piñata no topo mantêm o estado do bônus sempre visível `[DOCUMENTADO — p. 8]`.

## Contraste e Redundância Semântica (Pilar Visual)
- **Cartas *Papel Picado* (`A, K, Q, J`):** Combinam silhueta tipográfica central grande com cores distintas (vermelho, verde, azul, roxo), evitando dependência exclusiva de cor `[DOCUMENTADO — p. 10]` / `[INFERIDO]`.
- **Símbolos especiais e multiplicadores:** `Wild` e `Scatter` incluem texto legível; os `Gold Framed Symbols` exibem moldura dourada espessa e badge vermelho de alto contraste (`x2..x100`) `[DOCUMENTADO — p. 3, 5, 10]`.
- **Rastreamento de paylines:** Traços azul-dourados e marcadores numéricos laterais (`1..20`) indicam visualmente quais linhas pagaram `[DOCUMENTADO — p. 3, 7]`.

## Áudio, Movimento e Recomendações CORE_ZERO
- **Controle de som:** Botão `SOUND` alterna áudio `ON`/`OFF` no menu `MORE SETTINGS` `[DOCUMENTADO — p. 11]`.
- **Lacunas documentais:** `prefers-reduced-motion` (atenuação de explosões/confetes), legendas visuais para efeitos sonoros, modo alto contraste e alvos mínimos `>= 44×44 px`: `[NÃO DOCUMENTADO]`.
- **Diretriz para player local (`CORE_ZERO`):** Recomenda-se garantir área clicável `>= 44 px` no botão `Feature Buy` e nos controles secundários do dock, além de suporte a `Esc` para fechar modais (`Feature Buy` / `Max Win`) `[INFERIDO]`.
