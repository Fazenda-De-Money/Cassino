# Especificação de Animação — Fortune Tiger (`pgsoft/fortune-tiger`)

> **Regra documental:** O PDF descreve os estados lógicos e mostra quadros-chave em capturas estáticas `[DOCUMENTADO]`, sem especificar curvas de easing ou durações exatas em milissegundos `[NÃO DOCUMENTADO]`.

## 1. Ciclo Principal de Giro (Main Game)
1. **Splash → Main Game:** `[DOCUMENTADO — p. 5]` A tela inicial desaparece em fade-out revelando o jogo principal (`The main game is started when the splash screen fades out`).
2. **Início do Spin:** `[DOCUMENTADO — p. 9]` Toque em `SPIN` (ou `<Space>` no PC; segurar `<Space>` mantém giros contínuos até soltar) inicia a rotação vertical dos 3 cilindros (`Standard Spinning Reels` `[DOCUMENTADO — p. 4]`).
3. **Parada antecipada / Turbo:** `[DOCUMENTADO — p. 9]` Tocar no botão `SPIN` ou na área de jogo durante o giro interrompe os cilindros; `TURBO SPIN` reduz a duração do giro no jogo principal.
4. **Destaque de Vitória:** `[DOCUMENTADO — p. 6, p. 7]` Células participantes brilham com aura dourada e linhas conectadas por feixes luminosos; a faixa inferior alterna para fundo verde-ouro exibindo `Win <valor>`.

## 2. Mecânica de Respin (`Fortune Tiger Feature`)
- **Gatilho:** `[DOCUMENTADO — p. 3, p. 6]` Pode ser disparado aleatoriamente durante qualquer giro enquanto os cilindros estão rodando (`while the reels are spinning`). Hit rate da feature: `0.99%` `[DOCUMENTADO — p. 4]`.
- **Seleção de símbolo e filtragem:** `[DOCUMENTADO — p. 3, p. 6]` Um símbolo comum (excluindo `Wild`) é sorteado; os cilindros passam a conter apenas esse símbolo, `Wild` ou espaço vazio (`blank space`).
- **Loop de Respin Sticky:** `[DOCUMENTADO — p. 3, p. 6]`
  - Símbolos alvo ou `Wild` que aparecem permanecem fixos em suas posições (`staying in their positions`) com brilho dourado ao redor.
  - Posições vazias exibem fundo escuro texturizado e continuam girando nos respins subsequentes (`p. 3, p. 6`).
  - Na captura `p. 6` (esquerda), fogos de artifício fixam nas posições `(1,1),(2,2),(3,1),(1,3),(2,3),(3,3)` com `WILD` em `(2,1)`, totalizando `Win 1,000.00` nas linhas conectadas; na captura do meio, sacos da sorte + `WILD` acumulam deixando apenas 2 células escuras vazias antes da conclusão.
  - Se `>= 1` novo símbolo alvo ou `Wild` pousar após a parada, todos os cilindros giram novamente mantendo os anteriores fixos; se nenhum novo símbolo aparecer, o recurso termina e paga.
- **Reação do mascote:** `[DOCUMENTADO — p. 6]` O Tigre ergue os braços atrás do telhado com brilho solar intenso atrás de si e o fundo do grid torna-se dourado incandescente.

## 3. Multiplicador `x10` e Celebrações (`p. 6, p. 7`)
- **Condição `x10`:** `[DOCUMENTADO — p. 7]` Quando todos os 9 símbolos nos cilindros participam de uma vitória (ex.: grade `3x3` preenchida por um mesmo símbolo ou combinada com `Wild`), o prêmio recebe multiplicador `x10`.
- **Feedback visual `x10` (`p. 7`):**
  1. Caso 1 (`p. 7` esquerda): 3 linhas distintas preenchidas por sacos, fogos e laranjas — selo `x10` aparece no canto superior esquerdo junto ao tigre (`Win 900.00`).
  2. Caso 2 (`p. 7` direita): envelope vermelho preenchendo todas as posições — surge cartão central dourado gigante `"x10"` sobreposto ao grid enquanto `Win 2,000.00` é exibido na faixa.
- **Faixas de Big Win:** `[DOCUMENTADO — p. 4, p. 6]`
  - `Big Win`: `x20` a `< x35` (hit rate `1/68`).
  - `Mega Win`: `x35` a `< x50` (hit rate `1/2438`).
  - `Super Mega Win`: `>= x50` (hit rate `1/291`; overlay em tela cheia com chuva de moedas, tigre no topo, selo `虎` e botão `SHARE`).

## 4. Diretrizes de Implementação para Protótipo CORE_ZERO `[INFERIDO]`
- Respeitar `prefers-reduced-motion`: reduzir tremores de câmera, substituir explosão de partículas por crossfade limpo e manter transições de UI entre `150ms–300ms`.
- Durações sugeridas apenas para prototipagem neutra (não oficiais): giro padrão `~900–1200ms`, turbo `~450–600ms`, respin sticky `~700ms`.
- Em modo neutro CORE_ZERO (`14D`), animar apenas ciclos predefinidos sem aposta real nem autoplay.
