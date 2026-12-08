export const DECISIONS = [
  'Implementar no CORE_ZERO',
  'Implementar com ajustes',
  'Usar apenas como referência',
  'Descartar',
];

export const SECTIONS = [
  {
    id: 'originais',
    title: 'Originais Selecionados',
    subtitle: 'Plinko (física 2D Matter.js com Live Stats e rajadas) e Mines (NestJS + Socket.IO + Postgres/Redis).',
  },
  {
    id: 'slots',
    title: 'Slots Selecionados',
    subtitle: 'Lines, Ways, Cluster e Scatter Pays (Stake Web SDK + Math SDK Python local) e Parol Nights (40 linhas + Free Spins / Hold & Win).',
  },
];

export const GAMES = [
  {
    id: 'ansonh-plinko',
    section: 'originais',
    name: 'Plinko',
    origin: 'AnsonH/plinko-game (Svelte 5 + Matter.js)',
    kind: 'web-wrapper',
    targetUrl: 'http://127.0.0.1:4341',
    preview: '/previews/ansonh-plinko.png',
    tech: 'SvelteKit + Matter.js física 2D, escala de calor, animação dos bins e Live Stats',
    notes: 'Escolhido sobre o VFair pelo maior impacto visual/sonoro e rajadas rápidas; na produção CORE_ZERO o RNG/carteira será server-authoritative no motor.',
  },
  {
    id: 'vfair-mines',
    section: 'originais',
    name: 'Mines',
    origin: 'vfairgames/vfair-games (apps/mines-web + games-api)',
    kind: 'web-wrapper',
    targetUrl: 'http://127.0.0.1:4322',
    preview: '/previews/vfair-mines.png',
    tech: 'React + Socket.IO + NestJS + Postgres/Redis',
    notes: 'Escolha o número de minas, revele casas, encerre com Cashout (ou bomba) e inicie nova rodada.',
    vfairGameId: 'v_mines',
  },
  {
    id: 'stake-lines',
    section: 'slots',
    name: 'Lines',
    origin: 'engineio/web-sdk/apps/lines ↔ math-sdk/games/0_0_lines',
    kind: 'web-wrapper',
    targetUrl: 'http://127.0.0.1:4331/?rgs_url=127.0.0.1%3A4308%2Fapi%2Fstake-rgs%2F0_0_lines&sessionID=lab-lines&currency=USD&lang=en',
    preview: '/previews/stake-lines.png',
    tech: 'Svelte 5 + PixiJS 8 conectado ao Mock RGS local (Math SDK Python 0_0_lines)',
    notes: 'Cliente completo com botão BET, saldo fictício e Buy Bonus real via Math SDK 0_0_lines.',
  },
  {
    id: 'stake-ways',
    section: 'slots',
    name: 'Ways',
    origin: 'engineio/web-sdk/apps/ways ↔ math-sdk/games/0_0_ways',
    kind: 'web-wrapper',
    targetUrl: 'http://127.0.0.1:4332/?rgs_url=127.0.0.1%3A4308%2Fapi%2Fstake-rgs%2F0_0_ways&sessionID=lab-ways&currency=USD&lang=en',
    preview: '/previews/stake-ways.png',
    tech: 'Svelte 5 + PixiJS 8 conectado ao Mock RGS local (Math SDK Python 0_0_ways)',
    notes: 'Slot 5×3 Ways-to-win conectado ao modelo 0_0_ways do Math SDK.',
  },
  {
    id: 'stake-cluster',
    section: 'slots',
    name: 'Cluster',
    origin: 'engineio/web-sdk/apps/cluster ↔ math-sdk/games/0_0_cluster',
    kind: 'web-wrapper',
    targetUrl: 'http://127.0.0.1:4333/?rgs_url=127.0.0.1%3A4308%2Fapi%2Fstake-rgs%2F0_0_cluster&sessionID=lab-cluster&currency=USD&lang=en',
    preview: '/previews/stake-cluster.png',
    tech: 'Svelte 5 + PixiJS 8 conectado ao Mock RGS local (Math SDK Python 0_0_cluster)',
    notes: 'Cluster Pays completo com cascata e multiplicadores de posição conectado a 0_0_cluster.',
  },
  {
    id: 'stake-scatter',
    section: 'slots',
    name: 'Scatter Pays',
    origin: 'engineio/web-sdk/apps/scatter ↔ math-sdk/games/0_0_scatter',
    kind: 'web-wrapper',
    targetUrl: 'http://127.0.0.1:4334/?rgs_url=127.0.0.1%3A4308%2Fapi%2Fstake-rgs%2F0_0_scatter&sessionID=lab-scatter&currency=USD&lang=en',
    preview: '/previews/stake-scatter.png',
    tech: 'Svelte 5 + PixiJS 8 conectado ao Mock RGS local (Math SDK Python 0_0_scatter)',
    notes: 'Grade 6×5 pay-anywhere com multiplicadores em cascata conectado a 0_0_scatter.',
  },
  {
    id: 'parol-nights',
    section: 'slots',
    name: 'Parol Nights',
    origin: 'minterwelon-dev/Parol-Nights--Slots-Game',
    kind: 'web-wrapper',
    targetUrl: 'http://127.0.0.1:4342',
    preview: '/previews/parol-nights.png',
    tech: 'Phaser 3.90 + TypeScript + MockRGS interno',
    notes: 'Slot 5×3 com 40 linhas, Free Spins e Hold & Win.',
  },
];

export const ACQUISITION_OPTIONS = [];

export function getGameById(id) {
  return GAMES.find((g) => g.id === id) || null;
}
