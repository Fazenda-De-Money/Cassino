# 04 — Especificação de Animação: Mahjong Ways 2 (`pgsoft/mahjong-ways-2`)

## 1. Ciclo de Giro e Cascata
1. **Giro padrão (`Standard Spinning Reels`)**: Iniciado por `SPIN` (ou `<Space>` / segurar `<Space>` no PC); `TURBO SPIN` reduz a duração no Main Game `[DOCUMENTADO — pp. 4, 10]`.
2. **Parada antecipada**: Tocar no botão `SPIN` ou em qualquer região da área de jogo interrompe os rolos em andamento `[DOCUMENTADO — p. 10]`.
3. **Destaque e explosão em cascata**: Combinações adjacentes da esquerda para a direita (`2000 ways`, exemplo `1 x 3 x 2 = 6` na `p. 9`) acendem com brilho intenso dourado/branco enquanto peças não participantes escurecem (`pp. 6, 7`), explodem e as peças superiores descem em cascata até cessarem novas vitórias `[DOCUMENTADO — pp. 6, 9]`.

## 2. Máquina de Estados de Features e Multiplicadores
| Evento / Feature | Sequência Visual Observada | Origem |
|---|---|---|
| **Gold Plated -> Wild** | Peças douradas nos cilindros `2..4` envolvidas em vitória explodem com faíscas douradas e convertem-se em lingote `WILD` no início da cascata seguinte | `[DOCUMENTADO — p. 6]` |
| **Escalada do Multiplicador (Base)** | Barra superior avança a cada vitória em cascata: `x1 -> x2 -> x3 -> x5` no Main Game (4ª rodada em diante permanece em `x5`) | `[DOCUMENTADO — p. 7]` |
| **Gatilho de Free Spins** | 3+ Scatters (`胡`) ativam `10` Free Spins (`+2` por Scatter adicional); splash exibe dragão dourado em névoa esmeralda/ouro, medalhão `10` e botão `START` | `[DOCUMENTADO — pp. 3, 8]` |
| **Cilindro 3 Totalmente Dourado (FS)** | Durante todos os giros grátis, todas as 5 posições do cilindro central `3` (exceto Wild/Scatter) caem já em *Gold Plated*, ampliando a geração de `WILD`s em cascata; multiplicadores passam a `x2 -> x4 -> x6 -> x10` | `[DOCUMENTADO — pp. 3, 8]` |
| **Retrigger & Celebrações** | Novos 3+ Scatters nos Free Spins exibem overlay `12 FREE SPINS WON` diretamente sobre a grade, somando ao `REMAINING FREE SPIN` (`34`); vitórias altas disparam `SUPER MEGA WIN` com chuva de peças e moedas | `[DOCUMENTADO — pp. 3, 8]` |

## 3. Parâmetros de Economia Ligados à Animação
- **Tiers oficiais**: `Big Win` (`x20` a `x35`), `Mega Win` (`x35` a `x50`), `Super Mega Win` (`x50` e acima — `1/294`, `1/1201`, `1/2122`) `[DOCUMENTADO — p. 4]`.
- **Hit Rates**: `29.90%` geral (`29.44%` Main Game / `0.46%` Free Spins Feature) `[DOCUMENTADO — p. 4]`.
- **Transição inicial**: Splash screen realiza `fade-out` para revelar o Main Game `[DOCUMENTADO — p. 5]`.

## 4. Lacunas de Especificação Temporal
- **Tempos exatos em ms, curvas de easing, FPS e atraso entre colunas (`1..5`)**: `[NÃO DOCUMENTADO]`.
- **Velocidade exata da cascata e do modo `TURBO SPIN`**: `[NÃO DOCUMENTADO]`.
- **Duração da transição de paleta coral -> esmeralda ao entrar nos Free Spins**: `[NÃO DOCUMENTADO]`.
- **Feature Buy**: Inexistente na documentação oficial deste título `[DOCUMENTADO — pp. 1–10]`.
