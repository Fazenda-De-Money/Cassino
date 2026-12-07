# 02 — Inventário Completo da Interface Observável

Medições proporcionais extraídas de `reference-measurements.json` (`1080x1920`, razão `9:16` = `0.5625`).

## Inventário dos 11 Elementos (Seção 6)

| Elemento | Posição & Dimensões (% viewport) | Camada | Cores & Contraste Amostrados | Tipografia & Função | Toque / Render (`OBSERVED` / `INFERRED`) |
|---|---|---|---|---|---|
| `BACKGROUND` | `0%–100%` largura × topo `0%–19.5%` + piso `splash` | `L0–L1` | Céu azul profundo `#0e1c7f`, telhado/pilar templo `#883219`/`#a71412`, folhagem esmeralda no beiral | Sem texto (ambientação festiva e moldura arquitetônica) | Estático em idle + partículas `INFERRED`; `Canvas/WebGL` `INFERRED` |
| `MASCOT` | Topo centralizado `x ~25%–75%`, `y ~2%–21.5%` (`19.5%` altura) | `L2` | Pelo laranja/branco/preto, jaqueta carmesim + dourado, óculos escuros na testa, bilhete vermelho (`?` / `x10`) | Zero tipografia exceto ícone `?` ou badge `x10` no bilhete; âncora emocional e sinalizador de recurso especial | Sem hitbox principal (`OBSERVED`); animação contínua `Canvas/WebGL` `INFERRED` |
| `GAME_FRAME` | `x: 0%–100%`, `y: 19.5%–67.5%`; pilares laterais `0%–7.2%` e `92.8%–100%` | `L3–L5` | Ouro metálico `#a97824`, colunas carmesim `#a71412`, divisórias verticais em `35.7%` e `64.3%` | Marcadores numéricos de payline (`4, 2, 1, 3, 5`) embutidos nas colunas | Fixo; emoldura janela com recorte (`Mask`) `INFERRED` |
| `REELS` | `x: 7.2%–92.8%` (`85.6%` largura), `y: 22.0%–67.5%` (`45.5%` altura) | `L4` | Fundo pergaminho claro `#979567` para separar símbolos coloridos com nitidez | 3 colunas independentes × 3 linhas visíveis (grade 3×3) | Rolagem vertical mascarada (`Canvas/WebGL` `INFERRED`) |
| `SYMBOLS` | Célula ~`28.5%` largura × ~`15.1%` altura da tela (9 células) | `L4` | Laranja, envelope vermelho+ouro, bolsa rosa+moedas, ruyi jade+ouro, lingote ouro+roxo, Tigre `WILD` | Apenas o `WILD` exibe wordmark 3D dourado; demais ícones 100% pictóricos | Dimming de não-vencedores + aura radial ouro nos vencedores (`OBSERVED`) |
| `CONTROL_BAR` | Rodapé `y: 75.5%–100%` (`7.5%` telemetria + `17.0%` deck) | `L6` | Telemetria escura `#7a5f63` (branco `#fff` = contraste `5.76:1`); deck carmesim `#a32520` | Números tabulares (`9,750.00`, `250.00`, `0.00`) + labels curtos | Ancorado na zona natural do polegar; `Canvas UI` ou `DOM/WebGL` `INFERRED` |
| `PRIMARY_BUTTON` | Centralizado em `x ~39%–61%`, `y ~85%–97%` (~`22%` largura, circular) | `L7` | Esfera verde-esmeralda `#1fd05f` com dois dragões/setas douradas e aro ouro/orelhas | Sem texto; forma e cor isoladas criam foco instantâneo no polegar | Alvo `>> 48px` (`> 200px` em 1080p); ação Spin/Skip (`DOCUMENTED`) |
| `SECONDARY_BUTTONS` | Simétricos nas laterais: `TURBO`, `-`, `+`, `AUTO`, ícone `☰` | `L7` | Contornos circulares dourados em alto relevo sobre `#a32520` | Rótulos `TURBO`, `AUTO` em caps condensado; ícones de traço limpo | Espaçamento amplo evita toque acidental; no CORE_ZERO omitir Turbo/Auto |
| `RESULT_OVERLAY` | Inline em `y: 67.5%–75.5%` (`8.0%` altura) + texto `24.00` sobre a linha | `L5–L6` | Em idle: faixa vermelha `#bc1b2a` + texto verde-claro (`4.14:1`); em ganho: faixa verde `#80c42c` + `Win 48.00` branco (`2.13:1` — baixo para AA!) | Fonte display arredondada com contorno preto forte (`stroke`) para leitura | Nota crítica: contraste `#fff` sobre `#80c42c` é `2.13:1` (CORE_ZERO precisa usar verde escuro `#0e6b3d` ou `#06180e` sobre `#16b364`) |
| `SETTINGS_MODAL` | Canto inferior direito (`☰`) -> overlay | `L8` | `NOT_OBSERVED` em pixel | Ícones de som (música/SFX), histórico, regras | `POPUP_DOCUMENTED` / `POPUP_NOT_OBSERVED` ao vivo |
| `INFORMATION_MODAL` | Acessado via menu `☰` | `L8` | `NOT_OBSERVED` em pixel | Tabela de pagamentos dos 7 símbolos, linhas 1–5 e regra `x10` | `POPUP_DOCUMENTED` / `POPUP_NOT_OBSERVED` ao vivo |

## Diferenciação DOM vs SVG vs Canvas
- **Fortune Tiger (`INFERRED` / `DOCUMENTED`):** Interface inteira tipicamente renderizada dentro de um único `<canvas>` WebGL fullscreen (ex.: Cocos Creator / HTML5 canvas escalado), com possível overlay DOM apenas para loader/compliance. Confirmado que no **CORE_ZERO atual (`OBSERVED`)** há arquitetura híbrida limpa: `1` `<canvas>` WebGL2 (`slots-pixi-canvas`, `344x178px` em `390x844`) + `101` nós DOM (header, card, `outcome-bar`, footer CTA, modal `ℹ`) + `5` ícones SVG `lucide-react`.
