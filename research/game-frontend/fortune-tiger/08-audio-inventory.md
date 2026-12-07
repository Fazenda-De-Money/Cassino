# 08 — Inventário de Áudio e Recomendações Clean-Room (Seção 12)

> **Classificação estrita:** Como o demo ao vivo no `TARGET_URL` e em `pgsoft.com` esteve `UNAVAILABLE`, nenhum áudio real foi executado ou capturado (`NOT_OBSERVED` em execução; categorias musicais baseadas em `DOCUMENTED` oficial).

## 1. Mapeamento das 6 Categorias Sonoras

| Categoria | Classificação | Descrição Documentada (PG Soft) | Política & Alternativa Clean-Room no CORE_ZERO |
|---|---|---|---|
| **Ambiente / Trilha** | `DOCUMENTED` / `NOT_OBSERVED` | Trilha festiva fusionando instrumentos tradicionais chineses com batida eletrônica | **Não incluir trilha contínua auto-tocada** por padrão; opcional apenas via Web Audio API ou loop CC0 estritamente desligado no boot |
| **Navegação** | `DOCUMENTED` / `NOT_OBSERVED` | Cliques curtos em aberturas de menu/paytable/ajuste de aposta | Som sutil <= 40ms sintetizado em Web Audio API (opt-in já suportado no botão `Som` do header) |
| **Botões** | `DOCUMENTED` / `NOT_OBSERVED` | Ataque percussivo ao acionar botão Spin central | `createNeutralSoundCue().playCue("start")` (senoide neutra `440Hz`, 90ms, sem estímulo excitante) |
| **Movimento** | `DOCUMENTED` / `NOT_OBSERVED` | Rolar rítmico e ticks na parada sequencial de cada cilindro | Ticks suaves em `480Hz`->`440Hz` com envelope `exponentialRampToValueAtTime` de baixo ganho (`<= 0.25`) sincronizados à parada real de cada rolo |
| **Transições** | `DOCUMENTED` / `NOT_OBSERVED` | Subida harmônica no acionamento do modo respin especial | Somente som neutro discreto caso haja variação de estado visual |
| **Encerramento** | `DOCUMENTED` / `NOT_OBSERVED` | Clinker de moedas e fanfarra crescente em `Big/Mega Win` | **Proibido fanfarra/moedas.** Usar `playCue("reveal")` neutro (`520Hz`, 90ms), preservando `audio_required = false` |

## 2. Invariantes de Acessibilidade Sonora
1. **Desligado por padrão** no carregamento (`soundEnabled = false`).
2. Controles dedicados de **silenciamento rápido** no topo (`portfolio-sound-btn`) e volume no Estúdio Técnico.
3. Compreensão 100% independente de áudio (`aria-live="polite"` + feedback visual completo).
4. **Zero extração ou incorporação** de `.mp3`/`.ogg`/`.webm` proprietários de terceiros.
