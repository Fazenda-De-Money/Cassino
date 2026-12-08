const MOBILE_GAMES = [
  { id: 'vfair-limbo', name: 'Limbo', category: 'originais', tag: 'VFair' },
  { id: 'vfair-mines', name: 'Mines', category: 'originais', tag: 'VFair' },
  { id: 'vfair-plinko', name: 'Plinko', category: 'originais', tag: 'VFair' },
  { id: 'ansonh-plinko', name: 'Plinko', category: 'originais', tag: 'AnsonH' },
  { id: 'stake-number-picker', name: 'Number Picker', category: 'originais' },
  { id: 'stake-lines', name: 'Lines', category: 'slots' },
  { id: 'stake-ways', name: 'Ways', category: 'slots' },
  { id: 'stake-cluster', name: 'Cluster', category: 'slots' },
  { id: 'stake-scatter', name: 'Scatter Pays', category: 'slots' },
  { id: 'stake-price', name: 'Expanding Wilds', category: 'slots' },
  { id: 'parol-nights', name: 'Parol Nights', category: 'slots' },
  { id: 'payline', name: 'Payline 3×3', category: 'slots' },
  {
    id: 'fortune-tiger-web',
    name: 'Fortune Tiger',
    category: 'slots',
    preview: '/previews/fortune-tiger-desktop.png',
  },
];

let previewMap = {};
let activeCategory = 'todos';

function buildCard(game) {
  const card = document.createElement('a');
  card.className = 'm-card';
  card.href = `/mobile/play/${encodeURIComponent(game.id)}`;

  const thumb = document.createElement('div');
  thumb.className = 'm-thumb';
  const img = document.createElement('img');
  img.src = game.preview || previewMap[game.id] || '/previews/gallery-home.png';
  img.alt = game.name;
  img.loading = 'lazy';
  thumb.appendChild(img);

  if (game.tag) {
    const tag = document.createElement('span');
    tag.className = 'm-tag';
    tag.textContent = game.tag;
    thumb.appendChild(tag);
  }

  const info = document.createElement('div');
  info.className = 'm-info';

  const title = document.createElement('h2');
  title.className = 'm-title';
  title.textContent = game.name;

  const cta = document.createElement('span');
  cta.className = 'm-cta';
  cta.textContent = 'Jogar';

  info.append(title, cta);
  card.append(thumb, info);
  return card;
}

function renderGrid() {
  const list = activeCategory === 'todos'
    ? MOBILE_GAMES
    : MOBILE_GAMES.filter((g) => g.category === activeCategory);

  const grid = document.getElementById('m-grid');
  grid.innerHTML = '';
  for (const game of list) {
    grid.appendChild(buildCard(game));
  }
  document.getElementById('m-count').textContent = `${list.length} ${list.length === 1 ? 'jogo' : 'jogos'}`;
}

async function init() {
  try {
    const res = await fetch('/api/catalog');
    if (res.ok) {
      const cat = await res.json();
      previewMap = Object.fromEntries((cat.games || []).map((g) => [g.id, g.preview]));
    }
  } catch {
    // fallback estático já definido em buildCard
  }

  document.querySelectorAll('.m-filter').forEach((btn) => {
    btn.addEventListener('click', () => {
      activeCategory = btn.dataset.cat || 'todos';
      document.querySelectorAll('.m-filter').forEach((b) => b.classList.toggle('active', b === btn));
      renderGrid();
    });
  });

  renderGrid();
}

init();
