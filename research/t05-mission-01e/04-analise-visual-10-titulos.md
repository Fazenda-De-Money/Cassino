# Missão 01E — Análise Visual Individual dos 10 Títulos (PDFs Oficiais PG Soft)

- **Fontes examinadas:** 10 PDFs oficiais de `https://www.pgsoft.com/download/` mantidos localmente fora do Git (`research/game-documentation/pgsoft/<slug>/source.pdf`).
- **Novos exames integrais desta missão:**
  - `double-fortune`: `9p`, v`1.0.r632` (`24/09/2025`), SHA-256 `b749d13ddbe22ced92f3c685ea983b8cd92bb33be1036563af4581bde59fb366`.
  - `dreams-of-macau`: `10p`, v`1.0.r945` (`08/07/2025`), SHA-256 `c5fa0fdddde3e4e4203c31429d533abd59ff79ee39a0231d48f28953b43aef23`.
  - `totem-wonders`: `9p`, v`1.0 r3` (`08/07/2025`), SHA-256 `611286899c73137bc0a01a00cf5fdc4ee0bdb8a41cdee85d86dfb1adbf2f7cc2`.
- **Padrão transversal de controles & responsividade (`[DOCUMENTADO — p. 4 e última pág. dos 10 PDFs]`):** resolução ótima `1080×2340` (`19.5:9` retrato mobile), suporte HTML5/iOS/Android/MacOS/Windows, botão central `SPIN` (`<Space>` em PC), `TURBO`, `−`/`+`, `BET OPTIONS`, `AUTO SPIN`, `SOUND`, `PAYTABLE`, `RULES`, `HISTORY`. Curvas de easing, model sheets internos e trilhas sonoras não constam nos PDFs `[NÃO DOCUMENTADO]` e recebem `[HIPÓTESE DE IMPLEMENTAÇÃO]` para o clean-room.

---

## 01. Fortune Tiger (`ID 126`, `9p`, v`1.0 r5`, `08/07/2025`)

- **Tela de carregamento / Splash `[DOC p. 5]`:** retrato `19.5:9`, fogos na base, selo `x10 / 2500x`, fade-out para o palco principal.
- **Cenário e iluminação `[DOC p. 1, 5–7]`:** pátio de templo chinês diurno sob céu azul-celadon com nuvens e pétalas rosadas; na Feature transita para âmbar incandescente com raios solares radiais.
- **Personagem, model sheet, poses e expressões `[DOC p. 1, 5–7]`:** Tigre Dourado antropomórfico com óculos escuros e jaqueta vermelha sobre o telhado verde-jade. Poses observadas: aceno/repouso no telhado (`Main`), inclinação com patas erguidas e brilho solar (`Feature`), celebração frontal (`Super Mega Win`). Model sheet interno `[NÃO DOCUMENTADO]` → `[HIPÓTESE]`: 4 estados articulados (cabeça/orelhas/óculos/braços/pergaminho).
- **Símbolos, cilindros e molduras `[DOC p. 3, 5–8]`:** `3×3` (`5` linhas, marcadores `4,2,1,3,5` / `5,2,1,3,4`), `7` símbolos (`Wild` Tigre, Lingote, Jade, Bolsa, Envelope, Fogos, Laranja) + `blank space` marrom texturizado no respin; colunas carmesim com filigranas ouro e fundo pergaminho.
- **Controles, animações, transições e overlays `[DOC p. 3, 5–9]`:** orbe verde `SPIN` com orelhas douradas; giro vertical, travamento sticky na Feature, cartão central gigante `x10` em grid cheio e overlay `Super Mega Win`. `[HIPÓTESE]`: rolos em fitas contínuas a 60 fps (`~950ms` padrão, `~500ms` turbo).
- **Música, efeitos sonoros e responsividade:** trilha/SFX `[NÃO DOCUMENTADO]` → `[HIPÓTESE]`: guzheng pentatônico, clique de parada, sino sticky e gongo `x10`; retrato `19.5:9` com gabinete centralizado no desktop.

## 02. Fortune Ox (`ID 98`, `9p`, v`1.0 r923`, `08/07/2025`)

- **Tela de carregamento / Splash `[DOC p. 5]`:** Boi centralizado com fogos vermelhos e chamada `2000x`.
- **Cenário e iluminação `[DOC p. 1, 5–7]`:** arco chinês diurno com fitas festivas; na Feature o Boi assume aura **100% dourada** e feixe vertical incandescente no cilindro 2.
- **Personagem, model sheet, poses e expressões `[DOC p. 1, 3, 5–7]`:** Boi musculoso de jaqueta vermelha, óculos e argola nasal posicionado **na base inferior**; salta energizado na `Fortune Ox Feature`. Model sheet `[NÃO DOCUMENTADO]`.
- **Símbolos, cilindros e molduras `[DOC p. 4–8]`:** grade `3-4-3` (`10` linhas), `6` comuns + `Wild`; telhado verde com chifres dourados no topo e moldura carmesim.
- **Controles, animações, transições e overlays `[DOC p. 3, 5–9]`:** `SPIN` com chifres e argola; R1 e R3 espelhados com `RESPIN UNTIL WIN`, selo `x10` central em tela cheia (`WIN 20,000.00`).
- **Música, SFX e responsividade:** áudio `[NÃO DOCUMENTADO]` → `[HIPÓTESE]`: percussão taiko + metais na Feature; `19.5:9` retrato.

## 03. Fortune Rabbit (`ID 1543462`, `9p`, v`1.0`, `08/07/2025`)

- **Tela de carregamento / Splash `[DOC p. 5]`:** Coelho em skate neon com chamada `500x / 5000x`.
- **Cenário e iluminação `[DOC p. 1, 3, 5–6]`:** pagode noturno urbano neon-magenta/ciano com fogos e nuvens douradas na base.
- **Personagem, model sheet, poses e expressões `[DOC p. 1, 5–7]`:** Coelho branco *streetwear* de boné vermelho acima do telhado (`Main`, `Fortune Spins`, `Super Mega Win`). Model sheet `[NÃO DOCUMENTADO]`.
- **Símbolos, cilindros e molduras `[DOC p. 3, 5–8]`:** `3-4-3` (`10` linhas) em azul-marinho; `Prize Symbols` dourados numéricos (`0.5x–500x`) + medalhões `恭/發/財` nos pilares laterais.
- **Controles, animações, transições e overlays `[DOC p. 3, 6–9]`:** `SPIN` com orelhas de coelho; pergaminho `"8 FORTUNE SPINS"`, barra `"5 TO WIN!"`, contador `"FORTUNE SPIN: X"`.
- **Música, SFX e responsividade:** áudio `[NÃO DOCUMENTADO]` → `[HIPÓTESE]`: synthwave oriental; `19.5:9` retrato.

## 04. Fortune Mouse (`ID 68`, `9p`, v`1.0r749`, `08/07/2025`)

- **Tela de carregamento / Splash `[DOC p. 5]`:** Rato sobre moedas e lingotes sob cerejeiras rosa, texto `1000x`.
- **Cenário e iluminação `[DOC p. 1, 5–6]`:** pátio diurno verde-solar com cerejeiras e lanternas.
- **Personagem, model sheet, poses e expressões `[DOC p. 1, 5–7]`:** Rato em traje vermelho/ouro que **troca de posição** (base no `Main` → topo na `Feature`). Model sheet `[NÃO DOCUMENTADO]`.
- **Símbolos, cilindros e molduras `[DOC p. 4–8]`:** `3×3` (`5` linhas), `7` símbolos (`Wild` Rato, ornamento, envelopes, saco, fogos, tangerina, amendoins), fundo pergaminho claro.
- **Controles, animações, transições e overlays `[DOC p. 5–9]`:** `3 Wilds` fixos no cilindro central com `Respin Until Win` nos cilindros 1 e 3; `Super Mega Win`.
- **Música, SFX e responsividade:** áudio `[NÃO DOCUMENTADO]` → `[HIPÓTESE]`: flauta dizi leve; `19.5:9` retrato.

## 05. Fortune Dragon (`ID 1695365`, `11p`, v`1.0`, `08/07/2025`)

- **Tela de carregamento / Splash `[DOC p. 5]`:** Dragão envolvendo esfera facetada `x10` sobre fundo roxo-índigo.
- **Cenário e iluminação `[DOC p. 1, 5–7]`:** céu noturno roxo-magenta com raios de palco e nuvens lilás; ouro solar no topo em `Fortune Spins`.
- **Personagem, model sheet, poses e expressões `[DOC p. 1, 5–7]`:** Dragão verde de chifres vermelhos à direita do globo (`Main`) migrando para o portal solar superior (`Feature`).
- **Símbolos, cilindros e molduras `[DOC p. 3, 5–10]`:** `3×3` (`5` linhas) + **Multiplier Reel inferior** (`blank`, `x2`, `x5`, `x10`); `7` símbolos (`Wild` Dragão, lingote, envelopes, lanterna, fogo azul, nó místico, moedas).
- **Controles, animações, transições e overlays `[DOC p. 3, 6–11]`:** botão `Sure Win` opcional, `8 Fortune Spins` com 3 posições de multiplicador no topo.
- **Música, SFX e responsividade:** áudio `[NÃO DOCUMENTADO]` → `[HIPÓTESE]`: batida eletrônica + percussão festiva; `19.5:9` retrato.

## 06. Mahjong Ways (`ID 65`, `10p`, v`1.0`, `08/07/2025`)

- **Tela de carregamento / Splash `[DOC p. 5]`:** fileira curva de peças e caractere `胡`, chamada de multiplicadores crescentes.
- **Cenário e iluminação `[DOC p. 1, 3, 5–8]`:** mesa de feltro carmesim com brilho âmbar/dourado quente; barra verde-esmeralda em grandes ganhos.
- **Personagem / Poses `[DOC p. 1, 5–8]`:** **sem mascote** (foco tátil nas peças e placa `麻將胡了`).
- **Símbolos, cilindros e molduras `[DOC p. 5–9]`:** `5×4` (`1.024 ways`), peças marfim e *Gold Plated* (colunas `2–4` viram `Wild`), moldura madeira laqueada vermelha + barra superior `x1 x2 x3 x5` (`x2–x10` em FS).
- **Controles, animações, transições e overlays `[DOC p. 3, 6–10]`:** `SPIN` pedra jade; colapso em cascata após cada vitória, modal `FREE SPINS WON 12` e `TOTAL WIN`.
- **Música, SFX e responsividade:** áudio `[NÃO DOCUMENTADO]` → `[HIPÓTESE]`: estalo cerâmico de peças de mahjong + harpa chinesa; `19.5:9` retrato.

## 07. Mahjong Ways 2 (`ID 74`, `10p`, v`1.0r792`, `08/07/2025`)

- **Tela de carregamento / Splash `[DOC p. 5]`:** pirâmide de peças sob Dragão Dourado em céu turquesa-esmeralda.
- **Cenário e iluminação `[DOC p. 3, 5–8]`:** Main Game coral/terracota; Free Spins transiciona para **turquesa/esmeralda vibrante** com iluminação dourada.
- **Personagem / Esculturas `[DOC p. 1, 5–8]`:** sem mascote animado; **dragões dourados** flanqueiam a barra de multiplicadores e a faixa de ganho.
- **Símbolos, cilindros e molduras `[DOC p. 4–9]`:** grade assimétrica **`4-5-5-5-4`** (`2.000 ways`), `9` peças pagantes + `Wild` + `Scatter`; cilindro 3 100% *Gold Plated* nos Free Spins.
- **Controles, animações, transições e overlays `[DOC p. 3, 5–10]`:** `SPIN` turquesa com aro ouro; cascata progressiva, `10` Free Spins + retrigger `+2`, `Super Mega Win`.
- **Música, SFX e responsividade:** áudio `[NÃO DOCUMENTADO]` → `[HIPÓTESE]`: clique de marfim/ouro e crescendo por nível `x2→x10`; `19.5:9` retrato.

## 08. Double Fortune (`ID 48`, `9p`, v`1.0.r632`, `24/09/2025`)

- **Tela de carregamento / Splash `[DOC p. 5]`:** cortinas vermelhas, arco nupcial dourado iluminado ao centro e texto `100,000X / x8 MULTIPLIER`.
- **Cenário e iluminação `[DOC p. 1, 5, 7]`:** salão nupcial chinês carmesim com lanternas duplas iluminadas (`囍`), pétalas e cortinas laterais; aura rosa/ouro nos giros grátis.
- **Personagem, model sheet, poses e expressões `[DOC p. 1, 5, 7]`:** **casal de noivos** em traje tradicional vermelho/ouro acima do grid (mãos dadas sorrindo na capa e topo da tela; aparece também nos símbolos `Wild` e `Double Wild`). Model sheet `[NÃO DOCUMENTADO]`.
- **Símbolos, cilindros e molduras `[DOC p. 4–8]`:** `5×3` (`30` linhas) no `Main`; nos Free Spins divide-se em **duas grades `5×3` simultâneas** (topo + base) separadas por faixa `"WIN BOTH TOP & BOTTOM x8"`. Símbolos únicos e duplos (anel, envelope, sapato vermelho, doces, `A/K/Q/J`, `Wild` individual, `Double Wild` do casal, `Scatter` `囍`).
- **Controles, animações, transições e overlays `[DOC p. 5, 7, 9]`:** botão `SPIN` dourado com monograma estilizado; contagem dupla simultânea, selos gigantes `x8` em ambas as grades e `Scatter +1`.
- **Música, SFX e responsividade:** áudio `[NÃO DOCUMENTADO]` → `[HIPÓTESE]`: melodia festiva nupcial com sinos; `19.5:9` retrato.

## 09. Dreams of Macau (`ID 79`, `10p`, v`1.0.r945`, `08/07/2025`)

- **Tela de carregamento / Splash `[DOC p. 1, 5]`:** anfitriã em vestido vermelho de paetês lançando fichas e diamantes, chamada `Sticky Wilds-on-the-Way & Increasing Multipliers`.
- **Cenário e iluminação `[DOC p. 1, 5, 7]`:** salão de cassino noturno em Macau com lustres bokeh dourados, arcos iluminados e vitrines na base atrás do console.
- **Personagem, model sheet, poses e expressões `[DOC p. 1, 5, 7]`:** anfitriã loira em pose dinâmica de capa/splash e tela `FREE SPINS WON 15` (segurando taça/fichas) + retrato como símbolo de maior pagamento (`80`). Model sheet `[NÃO DOCUMENTADO]`.
- **Símbolos, cilindros e molduras `[DOC p. 4–9]`:** **`6×5` + cilindro horizontal `4×1` no topo** (`2.025–32.400 ways`), células multi-altura (`2..4` espaços) com moldura prata→ouro→`Wild` (`777`) com contador de usos (`1..3+`) no topo; carro esportivo, relógio, mala de notas, fichas, dados, `A/K/Q/J/10`, `Scatter` diamante.
- **Controles, animações, transições e overlays `[DOC p. 5, 7, 10]`:** botão `FEATURE BUY`, `Collapsing Reels` em cascata, orbe multiplicador crescente `x1..x20+` abaixo da grade nos Free Spins.
- **Música, SFX e responsividade:** áudio `[NÃO DOCUMENTADO]` → `[HIPÓTESE]`: lounge/jazz eletrônico com som de fichas e cascata; `19.5:9` retrato.

## 10. Totem Wonders (`ID 1338274`, `9p`, v`1.0 r3`, `08/07/2025`)

- **Tela de carregamento / Splash `[DOC p. 1, 5]`:** floresta noturna sob aurora boreal verde-azul, totens empilhados com relâmpago violeta e tochas de fogo azul, chamada `WIN MULTIPLIER REELS UP TO x25!`.
- **Cenário e iluminação `[DOC p. 1, 5, 7]`:** clareira indígena/nórdica noturna com pinheiros, neblina fria, aurora boreal animada e faíscas ciano/elétricas nos pilares de pedra.
- **Personagem / Totens `[DOC p. 1, 5, 7–8]`:** sem mascote único humano; os próprios **blocos totêmicos esculpidos** (águia dourada, urso magenta, lobo roxo, castor marrom, coruja verde, raposa azul) protagonizam a cena e acendem olhos/bocas nas vitórias. Model sheet `[NÃO DOCUMENTADO]`.
- **Símbolos, cilindros e molduras `[DOC p. 4–8]`:** grade central **`3-4-3`** (`10` linhas) flanqueada por **2 Win Multiplier Reels externos** (`x1, x2, x3, x5` ou `Wild` azul brilhante); quando `Wild` sai à esquerda ou direita transforma todo R1 ou R3 em `Wild` empilhado.
- **Controles, animações, transições e overlays `[DOC p. 5, 7–9]`:** botão `SPIN` em cálice/tigela de pedra com espiral de fogo azul; `Double Wild Feature` (Wild nos dois lados dispara respin dos multiplicadores até `x25`), linha luminosa ciano e `TOTAL WIN`.
- **Música, SFX e responsividade:** áudio `[NÃO DOCUMENTADO]` → `[HIPÓTESE]`: tambores tribais, estalos de pedra e vento com trovão no `Double Wild`; `19.5:9` retrato.
