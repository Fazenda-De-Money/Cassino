# Especificação de Animações — Lebre de Jade (`14D.4` & `14D.5.1`)

## 12 Estados Independentes do Personagem (`RABBIT_*`)
| Estado | Origem | Canais Principais | Duração (60fps) |
|---|---|---|---|
| `RABBIT_IDLE` | `OBSERVED` / `ORIGINAL_IMPLEMENTATION` | Micro-oscilação corporal, flutuação do skate, inércia leve nas orelhas | 180 frames (loop) |
| `RABBIT_BREATHING` | `OBSERVED` | Expansão torácica, elevação sincronizada dos ombros e ponta das orelhas | 150 frames (loop) |
| `RABBIT_BLINK` | `OBSERVED` | Fechamento duplo suave das pálpebras sobre os olhos jade | 90 frames (loop) |
| `RABBIT_EAR_MOVEMENT` | `ORIGINAL_IMPLEMENTATION` | Rotação assimétrica independente + flexão secundária (`leftEarFlex`/`rightEarFlex`) e retorno suave | 120 frames (loop) |
| `RABBIT_LOOK_LEFT` | `ORIGINAL_IMPLEMENTATION` | Inclinação cervical esquerda, olhar esquerdo e retardo inercial das orelhas | 120 frames |
| `RABBIT_LOOK_RIGHT` | `ORIGINAL_IMPLEMENTATION` | Inclinação cervical direita, olhar direito e retardo inercial das orelhas | 120 frames |
| `RABBIT_HEAD_MOVEMENT` | `OBSERVED` / `ORIGINAL_IMPLEMENTATION` | Inclinação vertical/lateral acompanhando os tambores durante o giro | 140 frames (loop) |
| `RABBIT_ARM_GESTURE` | `OBSERVED` | Braços erguidos com o talismã/gesto urbano durante evento | 120 frames (loop) |
| `RABBIT_BODY_MOVEMENT` | `OBSERVED` | Flexão do tronco + impulso vertical sobre o hover-skate | 120 frames (loop) |
| `RABBIT_ACCESSORY_MOVEMENT` | `ORIGINAL_IMPLEMENTATION` | Inclinação e brilho néon do hover-skate + giro sutil de boné/ombro | 120 frames (loop) |
| `RABBIT_TRANSFORMATION` | `OBSERVED` + `14D.5.1` | Revelação vertical progressiva para material 24k solar + brilho metálico + destaque frontal | 150 frames |
| `RABBIT_RETURN` | `ORIGINAL_IMPLEMENTATION` | Reversão suave da armadura dourada e pose até o repouso original | 120 frames |

## Física Dedicada das Orelhas
- Modelo de atraso elástico acoplado à velocidade angular da cabeça (`earInertia = -headAngularVel * 0.42 + secondaryWave`), permitindo flexão e retorno natural sem desconectar da base da cabeça.

## 8 Cenas Independentes (`SCENE_*`) & Sequência Cinematográfica `14D.5.1`
- `SCENE_SPLASH`, `SCENE_MAIN_IDLE`, `SCENE_SYMBOL_MOVEMENT`, `SCENE_CHARACTER_GESTURE`, `SCENE_TRANSFORMATION`, `SCENE_ALTERNATIVE_LAYOUT` (foco nas placas numéricas), `SCENE_INFORMATION_OVERLAY` e `SCENE_RETURN_TO_MAIN`.
- **Sequência `14D.5.1` integrada:** ocorre dentro do palco mantendo os rolos `3-4-3` visíveis, sincronizando iluminação volumétrica, contornos dourados nos símbolos, reflexo nas molduras, pose de destaque em primeiro plano, transformação 24k, contador tabular sobreposto e acorde pentatônico Web Audio com duração constante independente de valores.
