# 06 — Acessibilidade: Lucky Neko (`pgsoft/lucky-neko`)

## 1. Controles e Operação Motora
- **Toque e clique**: Todos os comandos principais (`SPIN`, `STOP`, `MINUS`, `PLUS`, `TURBO`, `AUTO`, `FEATURE BUY`, `WALLET BALANCE`, `BET AMOUNT`, `WIN AMOUNT`, `≡`) operam por toque simples `[DOCUMENTADO — pp. 9, 11]`.
- **Alvo ampliado de parada**: Tocar tanto no botão `SPIN` quanto em qualquer região da área de jogo interrompe o giro ativo `[DOCUMENTADO — p. 11]`.
- **Teclado (PC)**: Tecla `<Space>` inicia o giro e manter `<Space>` pressionada executa giros contínuos até ser solta `[DOCUMENTADO — p. 11]`.
- **Navegação por teclado em modais (`Tab`, `Esc`, setas)**: `[NÃO DOCUMENTADO]`.

## 2. Legibilidade Visual e Distinção de Símbolos
| Critério | Avaliação Baseada no Material Oficial | Origem |
|---|---|---|
| **Codificação dupla (Cor + Forma)** | Naipes (`10` verde, `J` azul, `Q` roxo, `K` vermelho, `A` laranja) e temáticos (*Maki*, *Nigiri*, *Sensu*, *Lanterna*, *Taiko*, *Cat*) possuem silhuetas distintas além da cor | `[DOCUMENTADO — p. 10]`, `[INFERIDO]` |
| **Molduras *Wilds-on-the-Way*** | Diferenciação entre prata (estágio 1) e ouro (estágio 2) apoia-se em matiz e brilho metálico, podendo exigir reforço de padrão/borda para daltonismo | `[DOCUMENTADO — p. 6]`, `[INFERIDO]` |
| **Escurecimento de contexto** | Células não envolvidas no ganho ou atrás de modais (`FEATURE BUY`) escurecem fortemente, destacando a informação ativa | `[DOCUMENTADO — pp. 6, 9]`, `[INFERIDO]` |
| **Contraste do HUD** | Valores numéricos brancos sobre pílulas marrom-escuras oferecem boa legibilidade; botões `CANCEL` (vermelho) e `START` (verde) trazem texto branco contornado | `[DOCUMENTADO — pp. 3, 9]`, `[INFERIDO]` |
| **Textos de multiplicador e Ways** | Fontes display com contorno escuro espesso (*x12*, *x24*, *SUPER MEGA WIN*) mantêm leitura mesmo sobre fundos luminosos | `[DOCUMENTADO — pp. 3, 8]` |

## 3. Movimento, Áudio e Carga Cognitiva
- **Redução de movimento (`prefers-reduced-motion`)**: `[NÃO DOCUMENTADO]`. Flashes radiais (`Cat Multiplier`, `SUPER MEGA WIN`), partículas de explosão e pétalas contínuas demandam opção de atenuação em implementações acessíveis `[INFERIDO — observado nas pp. 6, 7, 8]`.
- **Áudio**: Botão dedicado `SOUND` (`ON/OFF`) disponível nas configurações `[DOCUMENTADO — p. 11]`. Controle independente de BGM/SFX ou legendas visuais para eventos sonoros `[NÃO DOCUMENTADO]`.
- **Feedback redundante**: Multiplicadores (`x2` sobre o gato e `x12`/`x24` no painel) e valores de ganho (`WIN 20.00`) são exibidos visualmente sem depender de áudio `[DOCUMENTADO — pp. 3, 7, 8]`, `[INFERIDO]`.

## 4. Salvaguardas e Lacunas
- **Limites de *Auto Spin* (Jogo Responsável)**: Parada automática configurável por diminuição de saldo, aumento de saldo e ganho único máximo `[DOCUMENTADO — p. 11]`.
- **Leitores de tela / ARIA / Alto contraste / Zoom tipográfico**: `[NÃO DOCUMENTADO]` (interface em canvas HTML5 sem especificação semântica no PDF).
- **Indicador de toque / tamanho mínimo em px (44px)**: `[NÃO DOCUMENTADO]` em medidas absolutas; botões principais aparentam área generosa exceto o ícone `≡` no canto direito `[INFERIDO — observado na p. 9]`.
