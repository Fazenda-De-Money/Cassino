const slug = window.location.pathname.split('/').filter(Boolean).pop();
const res = await fetch('/api/catalog');
const data = await res.json();
const item = data.titles.find((t) => t.slug === slug);

const titleEl = document.getElementById('d-title');
const badgesEl = document.getElementById('d-badges');
const summaryEl = document.getElementById('d-summary');
const rowsEl = document.getElementById('d-rows');

if (!item) {
  titleEl.textContent = 'Título não encontrado no catálogo T05';
} else {
  titleEl.textContent = `${item.title} (#${item.game_id})`;
  badgesEl.innerHTML = `<span class="badge pend">${item.implementation_status}</span><span class="badge lic">${item.classification}</span><span class="badge lic">${item.license_status}</span>`;
  summaryEl.textContent = 'Este título foi inventariado e classificado, porém ainda aguarda sua etapa individual de produção clean-room após a conclusão integral do título anterior.';
  const rows = [
    ['Rota reservada', item.route],
    ['Repositórios de origem', item.repos.join(', ')],
    ['Documentação', item.docs_available],
    ['Engine', item.engine],
    ['Estrutura visual', item.visual_structure],
    ['Texturas / Animação / Áudio', `${item.formats.textures} · ${item.formats.animation} · ${item.formats.audio}`],
  ];
  rowsEl.innerHTML = rows.map(([k, v]) => `<tr><th>${k}</th><td>${v}</td></tr>`).join('');
}
