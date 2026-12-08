const grid = document.getElementById('priority-grid');
const statsEl = document.getElementById('top10-stats');
const tbody = document.getElementById('extras-tbody');
const filterInput = document.getElementById('extra-filter');

const badgeImpl = (status) =>
  status === 'IMPLEMENTADO'
    ? '<span class="badge impl">IMPLEMENTADO</span>'
    : `<span class="badge pend">${status}</span>`;

const renderPriority = (items) => {
  const ready = items.filter((t) => t.implementation_status === 'IMPLEMENTADO').length;
  statsEl.innerHTML = `<span class="pill ok">${ready}/10 Implementado</span><span class="pill">${items.length - ready}/10 Pendente</span>`;
  grid.innerHTML = items.map((t) => {
    const isReady = t.implementation_status === 'IMPLEMENTADO';
    const cta = isReady ? 'Abrir Demonstração' : 'Ver Dossiê';
    const cls = isReady ? 'btn btn-primary' : 'btn btn-secondary';
    return `<article class="card ${isReady ? 'ready' : ''}">
      <img class="cover" src="/assets/covers/${t.slug}.svg" alt="Capa de ${t.title}" width="400" height="500" loading="lazy" />
      <div class="card-body">
        <h3 class="card-title"><span>${String(t.order).padStart(2, '0')}. ${t.title}</span><span class="gid">#${t.game_id}</span></h3>
        <p class="meta">${t.visual_structure}</p>
        <div class="badges">${badgeImpl(t.implementation_status)}<span class="badge lic">${t.classification}</span></div>
        <a class="${cls}" href="${t.route}">${cta}</a>
      </div>
    </article>`;
  }).join('');
};

const renderExtras = (items, q = '') => {
  const term = q.trim().toLowerCase();
  const filtered = items.filter((t) => !term || t.title.toLowerCase().includes(term) || t.game_id.includes(term));
  tbody.innerHTML = filtered.map((t) => `<tr>
    <td><code>${t.game_id}</code></td>
    <td>${t.title}</td>
    <td>${t.repos.join(', ')}</td>
    <td>${badgeImpl(t.implementation_status)}</td>
    <td><span class="badge lic">${t.license_status}</span></td>
    <td><a href="${t.route}">Abrir Dossiê</a></td>
  </tr>`).join('');
};

const res = await fetch('/api/catalog');
const catalog = await res.json();
const top10 = catalog.titles.filter((t) => t.priority_top10);
const extras = catalog.titles.filter((t) => !t.priority_top10);
renderPriority(top10);
renderExtras(extras);
filterInput.addEventListener('input', (e) => renderExtras(extras, e.target.value));
