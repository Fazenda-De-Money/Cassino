# 05 — Catálogo de Prompts Individuais de Arte (Missão 20A)

> Regra de reuso: as **6 capas fornecidas** (`touro-obsidiana`, `lebre-de-jade`, `guardiao-lynx`, `dragao-de-jade`, `roleta`, `dados`) não devem ser regeneradas sem necessidade comprovada. Este catálogo documenta os prompts para os **banners limpos** (Prompt A/B), para os **demais 10 jogos ativos** quando houver produção de capas definitivas pelo T4, e para referência editorial completa.

---

## 1. Prompt-Base Reutilizável (`4:5`)

```text
Ilustração original premium para capa de demonstração gráfica Esmeralda Bet.
Título: {NOME}. Sujeito: {SUJEITO}. Cânone local: {CANON}. Cenário: {CENÁRIO}. Paleta: {PALETA}.
Composição vertical 4:5, enquadramento em três quartos dentro dos 80% centrais, iluminação cinematográfica coerente,
materiais físicos detalhados, profundidade atmosférica, espaço negativo no canto superior direito e zona inferior escura
para legenda HTML. Sem texto, sem logotipo, sem números, sem botões, sem moedas promocionais ou interface.
Negative: letras deformadas, marca d'água, mosaico, UI embutida, anatomia incoerente, cópia de mascote comercial.
```

---

## 2. Prompts dos Banners Limpos (Gerados nesta Missão)

- **Prompt A — Hero Desktop (`2560 × 960`, sem texto/logo/botão):**
  Templo monumental em pedra escura, mármore verde-esmeralda, detalhes em jade e ouro escovado, névoa discreta e luz lateral quente; Touro Obsidiana em primeiro plano à direita (chifres completos), acompanhado de Guardião Lynx e Lebre de Jade em segundo plano à direita; **45% do lado esquerdo escuro e livre** para texto HTML acessível. Zero letras, zero logotipos, zero botões.
- **Prompt B — Hero Mobile (`1080 × 960`, composição compacta independente):**
  Nova composição do mesmo templo escuro em pedra, jade e ouro para banner compacto mobile (`390 px` de largura); Touro Obsidiana na metade direita com chifres totalmente dentro do quadro e olhar voltado para a esquerda; **metade esquerda escura e limpa** para título HTML e botão `Explorar jogos`. Zero texto, zero logotipo, zero controles desenhados.

---

## 3. Prompts Individuais — Títulos Ativos sem Capa Exclusiva no Caderno (`10`) + Conceitual (`1`)

| ID | Título | Prompt Específico (`{SUJEITO} · {CENÁRIO} · {PALETA}`) |
| --- | --- | --- |
| `slots_3x1` | Cilindros 3×1 | Três janelas mecânicas ornamentais em latão e ônix com gemas geométricas, sem prêmios ou números. Cenário de câmara esmeralda escura. Paleta `#0B1411`, `#10C27A`, `#D9B56A`. |
| `coinflip` | Cara ou Coroa | Medalhão metálico dourado facetado suspenso com emblema geométrico de esmeralda, luz lateral verde discreta sobre basalto escuro. Zero símbolo monetário. Paleta `#D9B56A`, `#10C27A`, `#0B1411`. |
| `plinko` | Pirâmide Plinko | Painel triangular arquitetônico em pedra escura com pinos dourados e esferas translúcidas em descida sobre fundo verde-carvão profundo, sem tabela de multiplicadores. |
| `limbo` | Multiplicador Alvo | Arco abstrato ascendente de luz esmeralda e dourada cruzando anéis de medição sem texto numérico nem gráficos promocionais, atmosfera calma noturna. |
| `lunar-rabbit` | Coelho Lunar 3-4-3 | Lebre estilizada noturna sob lanternas orientais esmeralda e douradas, seguindo proporções aprovadas de `apps/player/public/art/lunar-rabbit/`. |
| `imperial-tiger` | Tigre Imperial 3×3 | Felino guardião dourado e negro em pórtico imperial esmeralda (`apps/player/public/art/imperial-tiger/`), armadura lacada e gemas verdes, pose serena 3/4. |
| `mines` | Campo de Cristais | Grade de blocos em obsidiana fosca com cristal esmeralda lapidado ao centro, luz sutil sem explosivos realistas nem valores numéricos. |
| `wheel` | Roda Esmeralda | Roda segmentada artesanal em mogno escuro, ouro escovado e lâminas esmeralda sem valores monetários desenhados, fundo câmara escura. |
| `crash` | Trajetória Crash | Feixe geométrico ascendente estilizado em cúpula estelar escura com arco dourado minimalista, sem indicadores numéricos nem botões. |
| `jackpot` | Anel Simbólico | Anel concêntrico em ouro e jade com setores geométricos de seleção simbólica sobre pedestal escuro, sem texto ou cifras monetárias. |
| `dragao-de-jade` | Dragão de Jade *(Pendente T4)* | Capa master já fornecida em caderno 20A (`1122×1402`). Manter fora do catálogo público até implementação e revisão de assets no T4. |

---

## 4. Checklist de Controle (`100 / 160 / 240 px`)

- Validar toda capa publicada em larguras `100 px`, `160 px` e `240 px` garantindo legibilidade, preservação de rosto/chifres/orelhas, ausência de corte na moldura e `sha256` registrado em `asset-manifest.json`.
