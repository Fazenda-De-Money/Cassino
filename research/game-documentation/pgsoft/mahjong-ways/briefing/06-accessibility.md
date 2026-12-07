# 06 — Acessibilidade: Mahjong Ways (`pgsoft/mahjong-ways`)

## 1. Controles e Operação Motora
- **Toque e clique**: Botões amplos e bem espaçados no deck inferior (`SPIN` central proeminente, `TURBO`, `-`, `+`, `AUTO`, `≡`) `[DOCUMENTADO — pp. 5, 10]`.
- **Alvo ampliado de parada**: Tocar no botão ou em qualquer ponto da área de jogo interrompe os rolos em movimento `[DOCUMENTADO — p. 10]`.
- **Teclado (PC)**: `<Space>` dispara o giro; pressionar e segurar `<Space>` mantém giros consecutivos até soltar `[DOCUMENTADO — p. 10]`.
- **Navegação por teclado em submenus (`Tab`/`Esc`)**: `[NÃO DOCUMENTADO]`.

## 2. Legibilidade Visual e Contraste
| Aspecto | Análise a partir das Imagens Oficiais | Origem |
|---|---|---|
| **Peças de Mahjong** | Alto contraste de fundo marfim claro contra símbolos em verde/azul/vermelho, com formas bem distintas (ideogramas vs. círculos vs. bambus) | `[DOCUMENTADO — pp. 5, 9]`, `[INFERIDO]` |
| **Peças *Gold Plated* vs. Normais** | Fundo amarelo-ouro vs. branco-marfim cria contraste de luminância perceptível mesmo para deficiências de visão de cor, embora `2 Círculos` e `2 Bambus` compartilhem matiz verde sobre ouro | `[DOCUMENTADO — pp. 6, 9]`, `[INFERIDO]` |
| **Foco em vitórias** | Escurecimento drástico das peças não vencedoras isola visualmente as combinações pagantes e o caminho da esquerda para a direita | `[DOCUMENTADO — pp. 6, 7]`, `[INFERIDO]` |
| **Barra de multiplicadores** | Números laranja-ouro sobre madeira vermelho-terracota têm contraste moderado quando inativos e alto brilho amarelo quando ativos (`p. 7`) | `[DOCUMENTADO — p. 7]`, `[INFERIDO]` |
| **Textos em banners pequenos** | Legendas corridas no banner (`WIN UP TO X10...`) têm tamanho reduzido em relação aos dígitos de `WIN` e `REMAINING FREE SPIN` | `[DOCUMENTADO — pp. 3, 5]`, `[INFERIDO]` |

## 3. Movimento, Áudio e Carga Cognitiva
- **Preferência de movimento reduzido (`prefers-reduced-motion`)**: `[NÃO DOCUMENTADO]`. Brilhos de cascata, chuva de moedas no `SUPER MEGA WIN` e partículas douradas exigem opção de redução em implementações acessíveis `[INFERIDO — observado nas pp. 6, 8]`.
- **Controle sonoro**: Botão `SOUND` (`ON/OFF`) no menu `[DOCUMENTADO — p. 10]`. Separação de volume BGM/SFX ou legendas visuais `[NÃO DOCUMENTADO]`.
- **Feedback visual redundante**: Multiplicadores (`x1..x5` / `x2..x10`), valores em dinheiro e contador de giros grátis são comunicados visualmente sem depender de áudio `[DOCUMENTADO — pp. 3, 7, 8]`, `[INFERIDO]`.

## 4. Salvaguardas e Lacunas
- **Jogo responsável (`Auto Spin`)**: Três condições automáticas de parada (*balance decreases by*, *balance increases by*, *single win exceeds*) configuráveis pelo jogador `[DOCUMENTADO — p. 10]`.
- **Leitores de tela / ARIA / Alto contraste**: `[NÃO DOCUMENTADO]` (renderização em canvas HTML5 sem árvore semântica descrita no PDF).
- **Tamanho mínimo de alvos em px (`44px`)**: `[NÃO DOCUMENTADO]` em pixels absolutos; o ícone `≡` no canto direito é visivelmente menor que os controles principais `[INFERIDO — observado na p. 5]`.
