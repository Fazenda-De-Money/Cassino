# 06 — Acessibilidade e Ergonomia: Wild Bandito

## Operação por Teclado e Toque (Pilar Motor)
- **Atalho de teclado (PC):** Pressionar `<Space>` inicia o giro na configuração atual; manter `<Space>` pressionado encadeia giros contínuos até soltar, reduzindo esforço repetitivo `[DOCUMENTADO — p. 10]`.
- **Alvo amplo de parada:** Durante a rotação, tanto o botão `SPIN` quanto toda a área do palco servem como zona de toque para parar os cilindros `[DOCUMENTADO — p. 10]`.
- **Lacunas motoras/navegação:** Suporte a navegação sequencial por `Tab`/`Enter`, foco visível de teclado, atributos `ARIA` e atalhos dedicados para menus: `[NÃO DOCUMENTADO]`.

## Ergonomia Mobile e Salvaguardas (Pilar Cognitivo)
- **Zona do polegar:** Botão `SPIN` grande centralizado na base (`~81%–100%`), ladeado por `-`, `+`, `TURBO` e `AUTO`, facilitando uso unilateral em `19.5:9` `[DOCUMENTADO — p. 5]` / `[INFERIDO]`.
- **Limites configuráveis no Auto Spin:** Três travas de controle de sessão: parar quando o saldo diminuir por valor X, aumentar por valor Y, ou se um ganho único exceder valor Z `[DOCUMENTADO — p. 10]`.
- **Feedback numérico contínuo:** O botão `STOP` exibe a contagem exata de giros restantes (`98`); durante o bônus, `REMAINING FREE SPIN: N` e o multiplicador `xN` no topo mantêm o estado explícito `[DOCUMENTADO — p. 8, 10]`.
- **Histórico auditável:** O menu `HISTORY` permite consultar rodadas anteriores com rolagem incremental e filtro por data via ícone de calendário `[DOCUMENTADO — p. 10]`.

## Contraste e Redundância Semântica (Pilar Visual)
- **Símbolos baixos (`10, J, Q, K, A`):** Combinam formato alfanumérico distinto com cores saturadas diferentes (vermelho, roxo, azul, verde, ouro), evitando dependência exclusiva de cor `[DOCUMENTADO — p. 9]` / `[INFERIDO]`.
- **Símbolos especiais rotulados:** `WILD` e `SCATTER` exibem texto embutido legível além das ilustrações (revólveres cruzados vs. trio de caveiras) `[DOCUMENTADO — p. 5, 9]`.
- **Gold Framed Symbols e foco de vitória:** Borda dourada espessa distingue células transformáveis mesmo em telas pequenas, e células não vencedoras escurecem para destacar combinações pagantes `[DOCUMENTADO — p. 3, 6, 7]` / `[INFERIDO]`.

## Áudio, Movimento e Recomendações CORE_ZERO
- **Controle de áudio:** Botão `SOUND` no menu `MORE SETTINGS` alterna o som entre `ON` e `OFF` `[DOCUMENTADO — p. 10]`.
- **Lacunas documentais:** `prefers-reduced-motion` (atenuação de explosões/chamas), legendas visuais para efeitos sonoros, modo alto contraste e alvos mínimos `>= 44×44 px`: `[NÃO DOCUMENTADO]`.
- **Diretriz para player local (`CORE_ZERO`):** Recomenda-se garantir área de toque `>= 44 px` nos botões `-`, `+`, `TURBO`, `AUTO` e `≡`, além de expor `aria-label` e opção de redução de movimento `[INFERIDO]`.
