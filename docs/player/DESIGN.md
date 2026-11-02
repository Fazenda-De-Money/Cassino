# DESIGN.md — Sistema Visual CORE_ZERO Player

> Sistema visual oficial do `apps/player`. 6 seções fixas, em ordem estrita.

## Visão
Instrumento editorial de laboratório em tema escuro calmo. Superfícies foscas profundas, um único destaque ciano-petróleo oxidado, dados financeiros em largura tabular fixa e zero ornamentos persuasivos.

## Cores
- Superfície (60%): `var(--background)` — dark padrão `oklch(0.15 0.01 250)` / light `oklch(0.985 0.004 250)`
- Secundária (30%): `var(--muted)` — dark `oklch(0.21 0.012 250)` / light `oklch(0.94 0.006 250)`
- Destaque (10%): `var(--primary)` — dark `oklch(0.74 0.12 192)` / light `oklch(0.45 0.11 192)`, reservada exclusivamente para: CTA primário, item ativo na navegação lateral, aba selecionada, anel de foco (`--ring`) e emblema CORE_ZERO.
- Destrutiva: `var(--destructive)` — dark `oklch(0.65 0.20 25)` / light `oklch(0.52 0.21 25)`, reservada para confirmação de ações irreversíveis (autoexclusão, encerramento de conta, revogação global).
- Foreground / contraste: AA mínimo `4.5:1` em texto normal (`--foreground` e `--muted-foreground`) e `>= 3:1` em controles e bordas interativas.
Modo: escuro como tema inicial (`:root`), com modo claro opcional alternável pelo usuário (`:root[data-theme="light"]`).

## Tipografia
- Display (`"IBM Plex Sans", "Noto Sans", system-ui, sans-serif`): títulos `h1`/`h2` com tracking moderado
- Body (`"IBM Plex Sans", "Liberation Sans", "Noto Sans", system-ui, sans-serif`): corpo, formulários e tabelas
- Mono (`"JetBrains Mono", "IBM Plex Mono", "Liberation Mono", ui-monospace, monospace`): valores `FCRED`, SHAs, digests e métricas estatísticas (`tabular-nums`)

Tamanhos (4 degraus exatos): `14px`, `16px`, `20px`, `28px` (micro-rótulos de tabela em `12px`)
Pesos (2 exatos): `400`, `600`
Altura de linha: body `1.5`, heading `1.2`
Comprimento de linha: máximo `68ch` para texto corrido
Banidas: `Inter`, `Geist`, `Space Grotesk`, `Fraunces`, `Mona Sans`, `Plus Jakarta Sans`, `Recoleta`, `Instrument Sans`.

## Elevação
Filosofia: flat estruturado por bordas finas e deslocamento sutil de luminosidade.
Tokens:
- `elev-0`: `none` — canvas e superfícies base
- `elev-1`: `0 1px 2px 0 oklch(0 0 0 / 0.28)` — cards de catálogo, tooltips e barras
- `elev-2`: `0 12px 32px -8px oklch(0 0 0 / 0.55)` — modais e notificações toast
Anti-pattern: glassmorphism em camadas (`backdrop-blur` empilhado) proibido.

## Componentes
- **Button**: raio `6px`, semibold (`600`), altura mínima `44px` (`min-h-11 px-4 py-2`) garantindo alvo tátil AA, anel `focus-visible` de `2px`.
- **Card**: superfície `--card` + borda `1px` sem barra lateral colorida e sem aninhamento (`Card` dentro de `Card`).
- **Input / Select**: altura `44px`, label associado explícito, estado inválido com texto + ícone + `aria-describedby`.
- **DataTable**: `overflow-x-auto`, cabeçalho semântico `<th>`, números alinhados via `tabular-nums`, estado de carregamento via `Skeleton`.
- **Modal**: centralizado em desktop e compacto em mobile, `Escape` e clique fora fecham, foco visível preservado.
- **Toast**: região `aria-live="polite"` no canto inferior direito, duração previsível, botão dispensar >= `44px`.
- **Motion e Responsividade**: transições `120ms ease-out` em micro-estados; `@media (prefers-reduced-motion: reduce)` zera durações para `0.01ms`. Sidebar vira drawer acessível abaixo de `1024px`.

## Regras (Faça / Não faça)
FAÇA:
- Diferenciar sempre `THEORETICAL`, `OBSERVED_LIVE`, `DOCUMENTED_FIXTURE` e `UNAVAILABLE`.
- Usar borda e ícone + texto em qualquer indicador de conectividade ou risco.
- Manter alvos interativos >= `44x44px` e `px-4 md:px-6 lg:px-8` no container principal.

NÃO FAÇA:
- Gradiente roxo/rosa ou texto em gradiente (`bg-clip-text`).
- Card com `border-l-4` colorida ou cartões aninhados.
- Exibir saldo `0,00 FCRED` quando Financial Core estiver offline/não configurado.
- Criar contagem regressiva, frases de escassez ou quase-vitórias simuladas.
