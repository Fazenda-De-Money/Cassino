# Acessibilidade e Ergonomia — Fortune Ox (`pgsoft/fortune-ox`)

> **Escopo:** Auditoria dos controles oficiais (`p. 9`) e capturas visuais (`p. 5–8`) para orientar requisitos de acessibilidade em protótipos CORE_ZERO (`LOCAL_ONLY = TRUE`).

## 1. Controles e Interação Documentados (`p. 9`)
- **Toque / Ponteiro:** `[DOCUMENTADO — p. 9]` Mesma suíte de 15 ações PG Soft por toque (`Tap`): `SPIN`, `STOP`, `MINUS`, `PLUS`, `TURBO SPIN`, `AUTO SPIN`, `WALLET BALANCE`, `BET AMOUNT`, `WIN AMOUNT`, `SOUND`, `PAYTABLE`, `RULES`, `HISTORY`, `MORE SETTINGS`, `CLOSE`.
- **Parada imediata por área ampla:** `[DOCUMENTADO — p. 9]` Tocar no botão `SPIN` ou em qualquer ponto da área de jogo interrompe o giro dos cilindros.
- **Teclado (PC):** `[DOCUMENTADO — p. 9]` Tecla `<Space>` inicia o giro; manter `<Space>` pressionado realiza giros contínuos. Navegação completa por teclado em menus (`Tab`/`Esc`/setas) não é especificada `[NÃO DOCUMENTADO]`.

## 2. Contraste Visual e Clareza Semântica
- **Grade `3-4-3` e símbolos (`p. 5, p. 8`):** `[DOCUMENTADO — p. 5, p. 8]` Fundo claro creme no estado normal oferece boa separação contra símbolos saturados (ouro, roxo, vermelho, azul-turquesa); na `Fortune Ox Feature`, o fundo escurece para realçar os cilindros sincronizados (`p. 6`).
- **Ponto de atenção — Números `1..10` laterais:** `[INFERIDO — p. 5, p. 6]` Números pequenos em branco/amarelo sobre coluna vermelha com textura ornamentada possuem baixo peso visual e contraste reduzido em resoluções compactas.
- **Ponto de atenção — Banner de texto dinâmico:** `[DOCUMENTADO — p. 5, p. 6, p. 7]` O texto `"X10 MULTIPLIER WITH FULL SCREEN WIN"` ocupa quase toda a largura da faixa (`p. 5`), exigindo fonte condensada; quando muda para `"WIN 20,000.00"` (`p. 7`), o contraste amarelo sobre fundo roxo mantém boa leitura `[INFERIDO]`.
- **Áudio:** `[DOCUMENTADO — p. 9]` Chave única `SOUND` (ON/OFF); separação de canais ou legendas visuais para efeitos sonoros não são documentadas `[NÃO DOCUMENTADO]`.

## 3. Recomendações de Acessibilidade para CORE_ZERO `[INFERIDO]`
| Critério | Observação na Fonte | Ação Requerida em Protótipo Próprio |
|---|---|---|
| Leitor de tela / ARIA | `[NÃO DOCUMENTADO]` | Anunciar estado dos 3 cilindros (`3-4-3`), linha vencedora e respin via `aria-live` |
| Redução de movimento | Salto do Boi + raios elétricos + coluna de luz (`p. 6`) | Honrar `prefers-reduced-motion`: desativar flashes e feixe cintilante |
| Teclado e foco | Apenas `<Space>` documentado `[DOCUMENTADO — p. 9]` | Suportar `Tab`, `Shift+Tab`, `Enter`, `Esc` com foco visível em todos os controles |
| Alvo tátil mínimo | Menu `≡` e `-`/`+` são compactos nas bordas `[INFERIDO — p. 5]` | Garantir área clicável `>= 44x44px` em todo controle |
| Simplificação `14D` | `Auto Spin` e apostas reais no oficial `[DOCUMENTADO — p. 9]` | Manter somente controles simples e saldo sintético sem dinheiro real |
| Formato monetário | Valores base em `EUR €0.20–€200` `[DOCUMENTADO — p. 4]` | Substituir por créditos neutros sem moeda real no CORE_ZERO |
