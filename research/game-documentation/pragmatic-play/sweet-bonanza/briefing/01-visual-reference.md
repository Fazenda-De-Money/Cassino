# 01 — Referência Visual: Sweet Bonanza®

## 1. Identificação e Escopo da Fonte
- **Título / Provedor:** `Sweet Bonanza®` / Pragmatic Play `[DOCUMENTADO — web]`.
- **URL oficial capturada:** `https://www.pragmaticplay.com/br/jogos/sweet-bonanza/` (`gameSymbol=vs20fruitsw`) `[DOCUMENTADO — web]`.
- **Fatias visuais auditadas:** `slice-desktop-01.png` e `slice-desktop-02.png` (`1440×1842`), `slice-mobile-01.png` e `slice-mobile-02.png` (`390×2357`) `[DOCUMENTADO — web]`.
- **Contexto da captura:** Página pública de produto em português brasileiro (`/br/`) com modal `18+` sobreposto; em `slice-desktop-01` o iframe exibe fundo escuro pré-pintura, enquanto em `slice-mobile-01` a tela de splash do jogo aparece visível acima do modal `[DOCUMENTADO — web]`.
- **Escopo não coberto pela captura:** Linhas 4–5 da grade na splash, estado de giro ativo, tabela de pagamentos completa e modal interno de regras (`i`) são `[NÃO DOCUMENTADO]` nesta captura.

## 2. Paleta Cromática Observada
| Camada / Elemento | Cor / Tom Predominante | Classificação |
| :--- | :--- | :--- |
| Fundo da página web | Roxo-ameixa profundo (`#16041c` aprox.) | `[INFERIDO]` de `slice-desktop-01/02` |
| Texto principal da página | Branco (`#ffffff`) e link azul (`Veridian`) no rodapé | `[DOCUMENTADO — web]` |
| Modal Age-Gate (cabeçalho) | Laranja facetado poligonal (`#ff800e` / degradê âmbar) | `[DOCUMENTADO — web]` |
| Modal Age-Gate (corpo / CTA) | Branco (`#ffffff`), texto escuro, botão pílula laranja | `[DOCUMENTADO — web]` |
| Céu e cenário Candy Land | Azul-pastel noturno/crepuscular e tons rosados nos doces | `[INFERIDO]` de `slice-mobile-01` |
| Moldura e células `6×5` | Borda listrada rosa-e-branco (bengala doce) + glacê superior; fundo lilás translúcido | `[DOCUMENTADO — web]` (`slice-mobile-01`) |
| Frutas observadas (linhas 1–3) | Amarelo (banana), vermelho (coração/maçã), roxo (ameixa), azul-violeta (uva), verde (maçã verde) | `[DOCUMENTADO — web]` (`slice-mobile-01`) |
| Botão splash `↻` | Círculo escuro com setas curvas e pequena coroa no topo esquerdo | `[DOCUMENTADO — web]` (`slice-mobile-01`) |

## 3. Tipografia e Identidade Gráfica
- **Logotipo do jogo:** `SWEET BONANZA` em letras arredondadas 3D estilo confeitaria com degradê amarelo-rosa-vermelho e contorno escuro, apoiado sobre o glacê da moldura `[DOCUMENTADO — web]` (`slice-mobile-01`).
- **Página hospedeira:** Sans-serif branca sobre fundo escuro para título `Sweet Bonanza®`, narrativa, lista `Que Esperar:` (3 marcadores) e `Info de jogo básica` (`RTP: 96.48%`) `[DOCUMENTADO — web]`.
- **Controles externos do embed:** `< Voltar para Jogos` à esquerda e `Tela Cheia` à direita `[DOCUMENTADO — web]`.
- **Famílias tipográficas exatas e numeração de multiplicadores (`2x`–`100x`) no canvas:** `[NÃO DOCUMENTADO]`.

## 4. Direção de Arte e Símbolos Observados
- **Universo visual:** Cenário Candy Land estilizado em 3D brilhante (casquinha de sorvete à esquerda, colinas de doces e cupcakes à direita), **sem personagem fixo na cena** `[DOCUMENTADO — web]` (`slice-mobile-01`).
- **Mapeamento das linhas 1–3 visíveis na grade `6×5` (`slice-mobile-01`):**
  - Linha 1 (cols 1–6): banana, doce coração vermelho, ameixa, uva, maçã verde, maçã verde `[DOCUMENTADO — web]`.
  - Linha 2 (cols 1–6): banana, banana, banana, banana, ameixa, maçã verde `[DOCUMENTADO — web]`.
  - Linha 3 (cols 1–6): uva, banana, banana, banana, ameixa, ameixa `[DOCUMENTADO — web]`.
  - Linhas 4–5: totalmente oclusas pelo cabeçalho do modal `18+` `[DOCUMENTADO — web]`.
- **Símbolos não visíveis nas fatias:** Demais doces coloridos (balas retangular/pentagonal/quadrada), melancia (se presente nas linhas ocultas), pirulito Scatter (`4–6` Scatters no texto) e bomba multiplicadora (`2x`–`100x`) são `[NÃO DOCUMENTADO]` visualmente na captura.

## 5. Lacunas Visuais para Produção (CORE_ZERO)
- Linhas 4–5 completas da splash e estado visual do HUD ativo (`SPIN`, aposta, saldo, `Ante Bet`, compra de Giros Grátis): `[NÃO DOCUMENTADO]`.
- Aparência exata dos símbolos multiplicadores (`2x`–`100x` nos Giros Grátis) e do Scatter: `[NÃO DOCUMENTADO]`.
- Telas de premiação (`BIG WIN`, banner de `10 Giros Grátis`) e modal de paytable: `[NÃO DOCUMENTADO]`.
- Dimensões nativas em `px` de spritesheets e textura das frutas/doces: `[NÃO DOCUMENTADO]`.
- Paleta de fundo exata em dia/bônus (caso haja variação cromática nos Giros Grátis): `[NÃO DOCUMENTADO]`.
- Efeito visual de destaque/explosão aplicado às frutas e balas vencedoras antes de caírem novos símbolos em cascata: `[NÃO DOCUMENTADO]`.
- Aparência do contêiner `16:9` no desktop pós-carregamento (na captura `slice-desktop-01`, o iframe aparece ainda escuro sem pintura do canvas): `[NÃO DOCUMENTADO]`.
- Estados visuais de hover, pressed e disabled dos controles internos do jogo e botão `↻`: `[NÃO DOCUMENTADO]`.
- Símbolo exato de `Scatter` (mencionado no texto como `4` a `6` Scatters concedendo até `100x` e `10 Giros Grátis`): `[NÃO DOCUMENTADO]` visualmente nas fatias.
- Badges ou indicadores de volatilidade dentro da splash de `Sweet Bonanza` (ocultos pelo modal `18+` em `slice-mobile-01` e ausentes em `slice-desktop-01`): `[NÃO DOCUMENTADO]`.
- Estilo tipográfico da tela de resumo de ganhos ao término de uma sequência em cascata com multiplicadores somados (`2x`–`100x`): `[NÃO DOCUMENTADO]`.
- Presença visual de opção `Ante Bet` ou `Buy Feature` na lateral esquerda do palco durante o jogo ativo: `[NÃO DOCUMENTADO]`.
- Tratamento gráfico de partículas açucaradas ou confetes durante grandes prêmios: `[NÃO DOCUMENTADO]`.
- Variação visual de realce nos símbolos de frutas/doces durante contagem de `8` a `12 ou mais` ocorrências antes do desaparecimento em cascata: `[NÃO DOCUMENTADO]`.
- Contraste e legibilidade da barra inferior de saldo/aposta dentro do contêiner `16:9` no viewport mobile `390px`: `[NÃO DOCUMENTADO]`.
- Aparência do selo ou contador de giros restantes durante o modo `10 Giros Grátis`: `[NÃO DOCUMENTADO]`.
- Representação gráfica exata do rótulo `Info de jogo básica` caso integrado em catálogo offline: `[DOCUMENTADO — web]` (texto), `[INFERIDO]` (estilo).
