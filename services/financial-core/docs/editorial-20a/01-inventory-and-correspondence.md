# 01 — Inventário Real e Correspondência Artística (Missão 20A)

> Escopo: homologação privada (`Esmeralda Bet`), dados sintéticos, sem dinheiro real.
> Fontes auditadas em leitura: `/home/curto-circuito/Documentos/DEV/Cassino/apps/player/src/` (`catalog-v1.ts`, `demo-scenarios.ts`, `portfolio-registry.ts`, `app/demos/[demo]/page.tsx`, `app/mobile-shell-preview/game-lab-13d2/[slug]/page.tsx`) e `/home/curto-circuito/Downloads/Imagem do ChatGPT 7 de dez. de 2026, 23_14_*.png`.

---

## 1. Resumo do inventário ativo (`15` títulos reais)

| Grupo | Qtd | IDs reais no Player | Status no catálogo 20A |
| --- | ---: | --- | --- |
| `CATALOG_V1` | 6 | `roulette_eu`, `dice`, `slots_3x1`, `coinflip`, `plinko`, `limbo` | `ACTIVE` (com rota `/simulation/<id>`) |
| Slots / Personagens (`T3` / `T4`) | 5 | `obsidian-bull`, `jade-hare`, `guardian-lynx`, `lunar-rabbit`, `imperial-tiger` | `ACTIVE` (com rota `/demos/<id>`) |
| `VISUAL_DEMO` (`10D.1`) | 4 | `mines`, `wheel`, `crash`, `jackpot` | `ACTIVE` (com rota `/demos/<id>`) |
| Conceitual sem implementação | 1 | `dragao-de-jade` (`Fortune Dragon` / `demoSlug: null`) | **`CONCEPTUAL_PENDING_T4`** (bloqueado fora da Home/Catálogo) |

---

## 2. Correspondência das 6 capas fornecidas (`1122 × 1402 px`)

| Arquivo fonte (`/home/curto-circuito/Downloads/`) | ID / Pasta 20A | Rotas reais existentes | Correspondência visual e observações |
| --- | --- | --- | --- |
| `...23_14_24-1.png` | `touro-obsidiana` (`obsidian-bull`) | `/demos/obsidian-bull`, `/mobile-shell-preview/game-lab-13d2/obsidian-bull` | **ALTA.** Alinha com o Touro Obsidiana 3D (`obsidian-bull-13d3/guardian-bull-idle.webp`): chifres curvos dourados, pele negra e armadura esmeralda/ouro. |
| `...23_14_25-2.png` | `lebre-de-jade` (`jade-hare`) | `/demos/jade-hare`, `/mobile-shell-preview/game-lab-13d2/jade-hare` | **DIVERGÊNCIA_ESTILÍSTICA.** Capa mostra coelha branca realista em traje jade/vermelho/ouro; palco `14D.4` atual usa mascote vetorial dourada com boné. Handoff enviado ao T4 para alinhamento. |
| `...23_14_26-3.png` | `guardiao-lynx` (`guardian-lynx`) | `/demos/guardian-lynx`, `/mobile-shell-preview/game-lab-13d2/guardian-lynx` | **DIVERGÊNCIA_ESTILÍSTICA.** Mesmo arquétipo felino âmbar com olhos esmeralda; capa adota acabamento 3D realista vs mascote estilizado `14D.3`. Handoff enviado ao T4. |
| `...23_14_27-4.png` | `dragao-de-jade` (`N/A`) | Nenhuma (`demoSlug: null` em `portfolio-registry.ts`) | **BLOQUEADO (`CONCEPTUAL_PENDING_T4`).** Processado apenas em `/art-audit` para revisão T4; proibido na Home e na grade `Todos os jogos`. |
| `...23_14_28-5.png` | `roleta` (`roulette_eu`) | `/simulation/roulette_eu`, `/mobile-shell-preview/stage/roulette_eu` | **APROVADA_DECORATIVA.** Roda europeia em madeira, verde e ouro. Números na capa são estritamente ilustrativos (não usar como tabela de regras). |
| `...23_14_30-6.png` | `dados` (`dice`) | `/simulation/dice`, `/mobile-shell-preview/stage/dice` | **APROVADA_DECORATIVA.** Dois dados rubi em 3D. Nota obrigatória na página da demo: `CATALOG_V1` simula **um único D6** equiprovável (`1..6`). |

---

## 3. Demais `10` jogos reais ativos no catálogo editorial

Para os 10 títulos sem capa no caderno de `artes_esmeralda`, reutilizam-se os assets locais já aprovados em `Cassino/apps/player/public/art/` com moldura `4:5` e título HTML limpo no card, mantendo prompts individuais em [`05-art-prompts-catalog.md`](./05-art-prompts-catalog.md) para futura geração editorial:

| ID Real | Título Editorial | Categoria | Rota Real | Fonte Local Reutilizada |
| --- | --- | --- | --- | --- |
| `slots_3x1` | Cilindros 3×1 | `slots` | `/simulation/slots_3x1` | `emerald/opt/model-slots-768.webp` |
| `coinflip` | Cara ou Coroa | `mesa` | `/simulation/coinflip` | `emerald/opt/model-coin-768.webp` |
| `plinko` | Pirâmide Plinko | `outros` | `/simulation/plinko` | `emerald/opt/model-plinko-768.webp` |
| `limbo` | Multiplicador Alvo | `outros` | `/simulation/limbo` | `emerald/opt/model-limbo-768.webp` |
| `lunar-rabbit` | Coelho Lunar 3-4-3 | `slots` | `/demos/lunar-rabbit` | `emerald/portfolio/card-lunar-rabbit.jpg` |
| `imperial-tiger` | Tigre Imperial 3×3 | `slots` | `/demos/imperial-tiger` | `emerald/portfolio/card-imperial-tiger.jpg` |
| `mines` | Campo de Cristais (Mines) | `outros` | `/demos/mines` | `emerald/portfolio/card-mines.jpg` |
| `wheel` | Roda Esmeralda | `outros` | `/demos/wheel` | `emerald/portfolio/card-wheel.jpg` |
| `crash` | Trajetória Crash | `outros` | `/demos/crash` | `emerald/portfolio/card-crash.jpg` |
| `jackpot` | Anel Simbólico | `outros` | `/demos/jackpot` | `emerald/portfolio/card-jackpot.jpg` |

---

## 4. Banners de referência (uso restrito)

- `Imagem do ChatGPT 7 de dez. de 2026, 23_14_31-7.png` (`1672 × 941 px`) -> arquivado apenas como referência desktop; **proibido como fundo de produção** por conter logo, texto (`"Cassino online com os melhores jogos..."`) e botão desenhado.
- `Imagem do ChatGPT 7 de dez. de 2026, 23_14_32-8.png` (`941 × 1672 px`) -> arquivado apenas como referência mobile; **proibido como fundo de produção** pelos mesmos motivos e pela proporção vertical excessiva (`9:16`).
- Substituição obrigatória: dois banners **limpos** (desktop panorâmico e mobile compacto), gerados sem texto, sem logo e sem controles na imagem, recebendo H1, descrição, CTA e aviso de homologação em HTML acessível.
