const STORAGE_KEY = 'core_zero_gallery_evals_v1';

let catalog = { sections: [], games: [], decisions: [], acquisitionOptions: [] };
let evaluations = {};

function showToast(msg) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.hidden = false;
  clearTimeout(showToast.t);
  showToast.t = setTimeout(() => { el.hidden = true; }, 2200);
}

function loadLocalMirror() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
  } catch {
    return {};
  }
}

function saveLocalMirror(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // ignorar falha de quota
  }
}

function updateCounter() {
  const primary = catalog.games.filter((g) => !g.aliasOf);
  const count = primary.filter((g) => evaluations[g.id]?.decision || evaluations[g.id]?.notes?.trim()).length;
  document.getElementById('summary-counter').textContent = `${count} / ${primary.length} avaliados`;
}

async function persistEvaluation(gameId, decision, notes, statusEl) {
  const key = catalog.games.find((g) => g.id === gameId)?.aliasOf || gameId;
  const payload = { decision, notes };
  if (!decision && !notes.trim()) {
    delete evaluations[key];
  } else {
    evaluations[key] = payload;
  }
  saveLocalMirror(evaluations);
  updateCounter();

  try {
    const res = await fetch(`/api/evaluations/${encodeURIComponent(gameId)}`, {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (res.ok) {
      evaluations = await res.json();
      saveLocalMirror(evaluations);
      updateCounter();
      if (statusEl) statusEl.textContent = 'Salvo localmente';
    }
  } catch {
    if (statusEl) statusEl.textContent = 'Salvo no navegador';
  }
}

function kindLabel(game) {
  if (game.kind === 'desktop-pygame') return 'App Desktop (Pygame)';
  if (game.kind === 'lab-viewer') return 'Visualizador do Laboratório';
  return 'Web Local';
}

function buildCard(game) {
  const canonicalId = game.aliasOf || game.id;
  const saved = evaluations[canonicalId] || { decision: '', notes: '' };
  const playUrl = `${window.location.origin}/play/${game.id}`;

  const card = document.createElement('article');
  card.className = 'card';
  card.dataset.gameId = game.id;

  const previewWrap = document.createElement('div');
  previewWrap.className = 'preview-wrap';
  const img = document.createElement('img');
  img.src = game.preview;
  img.alt = `Prévia de ${game.name}`;
  img.loading = 'lazy';
  img.onerror = () => {
    img.remove();
    const ph = document.createElement('div');
    ph.className = 'preview-placeholder';
    ph.textContent = game.desktopCmd ? 'Aplicativo Pygame Desktop (sem web nativa)' : 'Prévia local pendente de captura';
    previewWrap.appendChild(ph);
  };
  const pill = document.createElement('span');
  pill.className = 'kind-pill';
  pill.textContent = kindLabel(game);
  previewWrap.append(img, pill);

  const body = document.createElement('div');
  body.className = 'card-body';

  const title = document.createElement('h3');
  title.className = 'card-title';
  title.textContent = game.name;

  const origin = document.createElement('div');
  origin.className = 'card-origin';
  origin.textContent = game.origin;

  const tech = document.createElement('div');
  tech.className = 'card-tech';
  tech.textContent = game.tech;

  const notes = document.createElement('div');
  notes.className = 'card-notes';
  notes.textContent = game.notes;

  const links = document.createElement('div');
  links.className = 'card-links';

  if (game.kind === 'desktop-pygame') {
    const launchBtn = document.createElement('button');
    launchBtn.type = 'button';
    launchBtn.className = 'btn btn-primary';
    launchBtn.textContent = 'Abrir aplicativo Pygame';
    launchBtn.onclick = async () => {
      const res = await fetch('/api/desktop/launch/fortune-tiger-sim', { method: 'POST' });
      const data = await res.json();
      showToast(data.ok ? 'Fortune Tiger Simulator iniciado no desktop (:0)' : (data.error || 'Falha ao iniciar desktop'));
    };
    const copyCmd = document.createElement('button');
    copyCmd.type = 'button';
    copyCmd.className = 'btn btn-secondary btn-small';
    copyCmd.textContent = 'Copiar comando';
    copyCmd.onclick = async () => {
      await navigator.clipboard.writeText(game.desktopCmd);
      showToast('Comando copiado');
    };
    links.append(launchBtn, copyCmd);

    if (game.secondaryUrl) {
      const webAlt = document.createElement('a');
      webAlt.className = 'btn btn-secondary btn-small';
      webAlt.href = game.secondaryUrl;
      webAlt.textContent = game.secondaryLabel || 'Visualizador web complementar';
      links.appendChild(webAlt);
    }

    const cmdBox = document.createElement('div');
    cmdBox.className = 'cmd-box';
    cmdBox.textContent = game.desktopCmd;
    body.append(title, origin, tech, notes, links, cmdBox);
  } else {
    const openBtn = document.createElement('a');
    openBtn.className = 'btn btn-primary';
    openBtn.href = `/play/${game.id}`;
    openBtn.textContent = 'Abrir jogo';

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'btn btn-secondary btn-small';
    copyBtn.textContent = 'Copiar link';
    copyBtn.onclick = async () => {
      await navigator.clipboard.writeText(playUrl);
      showToast(`Link copiado: ${playUrl}`);
    };
    links.append(openBtn, copyBtn);

    const chip = document.createElement('div');
    chip.className = 'url-chip';
    chip.title = playUrl;
    chip.textContent = playUrl;
    body.append(title, origin, tech, notes, links, chip);
  }

  const evalBox = document.createElement('div');
  evalBox.className = 'eval-box';
  const evalLabel = document.createElement('div');
  evalLabel.className = 'eval-label';
  evalLabel.textContent = game.aliasOf ? 'Decisão (sincronizada com o item principal):' : 'Sua decisão:';

  const group = document.createElement('div');
  group.className = 'decision-group';
  const radioName = `decision-${game.id}`;
  const statusEl = document.createElement('div');
  statusEl.className = 'save-status';

  const textarea = document.createElement('textarea');
  textarea.className = 'notes-input';
  textarea.placeholder = 'O que deve ser melhorado?';
  textarea.setAttribute('aria-label', `O que deve ser melhorado em ${game.name}`);
  textarea.value = saved.notes || '';

  for (const opt of catalog.decisions) {
    const label = document.createElement('label');
    label.className = 'decision-opt';
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = radioName;
    input.value = opt;
    input.checked = saved.decision === opt;
    input.addEventListener('change', () => {
      persistEvaluation(game.id, opt, textarea.value, statusEl);
    });
    const span = document.createElement('span');
    span.textContent = opt;
    label.append(input, span);
    group.appendChild(label);
  }

  const clearBtn = document.createElement('button');
  clearBtn.type = 'button';
  clearBtn.className = 'btn btn-secondary btn-small';
  clearBtn.textContent = 'Limpar decisão';
  clearBtn.onclick = () => {
    group.querySelectorAll('input[type="radio"]').forEach((r) => { r.checked = false; });
    persistEvaluation(game.id, '', textarea.value, statusEl);
  };

  let notesTimer = null;
  textarea.addEventListener('input', () => {
    clearTimeout(notesTimer);
    notesTimer = setTimeout(() => {
      const checked = group.querySelector('input[type="radio"]:checked');
      persistEvaluation(game.id, checked ? checked.value : '', textarea.value, statusEl);
    }, 220);
  });

  evalBox.append(evalLabel, group, textarea, clearBtn, statusEl);
  body.appendChild(evalBox);
  card.append(previewWrap, body);
  return card;
}

function renderGallery() {
  const root = document.getElementById('gallery-root');
  root.innerHTML = '';

  for (const section of catalog.sections) {
    const items = catalog.games.filter((g) => g.section === section.id);
    if (items.length === 0) continue;

    const block = document.createElement('section');
    block.className = 'section-block';
    block.id = `sec-${section.id}`;

    const head = document.createElement('div');
    head.className = 'section-head';
    const h2 = document.createElement('h2');
    h2.textContent = section.title;
    const sub = document.createElement('p');
    sub.textContent = section.subtitle;
    head.append(h2, sub);

    const grid = document.createElement('div');
    grid.className = 'cards-grid';
    for (const game of items) {
      grid.appendChild(buildCard(game));
    }
    block.append(head, grid);
    root.appendChild(block);
  }

  const acqRoot = document.getElementById('acquisition-section');
  acqRoot.innerHTML = '';
  if (Array.isArray(catalog.acquisitionOptions) && catalog.acquisitionOptions.length > 0) {
    const box = document.createElement('div');
    box.className = 'acq-box';
    const h2 = document.createElement('h2');
    h2.textContent = 'Opções para aquisição (sem pacotes comprados no workspace)';
    const p = document.createElement('p');
    p.className = 'subtitle';
    p.textContent = 'Nenhum template comercial pago foi encontrado no workspace. Nenhuma compra foi realizada; itens abaixo são apenas referência externa com preço público conhecido.';
    const ul = document.createElement('ul');
    ul.className = 'acq-list';
    for (const item of catalog.acquisitionOptions) {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = item.url;
      a.target = '_blank';
      a.rel = 'noreferrer noopener';
      a.textContent = item.title;
      li.append(a, ` — ${item.price} (${item.reason})`);
      ul.appendChild(li);
    }
    box.append(h2, p, ul);
    acqRoot.appendChild(box);
  }
  updateCounter();
}

async function fetchExportMarkdown() {
  const res = await fetch('/api/evaluations/export.md');
  return res.text();
}

async function init() {
  const [catRes, evalRes] = await Promise.all([
    fetch('/api/catalog'),
    fetch('/api/evaluations'),
  ]);
  catalog = await catRes.json();
  const serverEvals = await evalRes.json();
  evaluations = Object.keys(serverEvals).length > 0 ? serverEvals : {};
  saveLocalMirror(evaluations);
  renderGallery();

  const dialog = document.getElementById('export-dialog');
  const mdArea = document.getElementById('export-markdown-text');

  document.getElementById('btn-export-preview').onclick = async () => {
    mdArea.value = await fetchExportMarkdown();
    dialog.showModal();
  };

  document.getElementById('btn-export-download').onclick = async () => {
    const md = await fetchExportMarkdown();
    const blob = new Blob([md], { type: 'text/markdown;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'core-zero-avaliacao-jogos.md';
    a.click();
    URL.revokeObjectURL(url);
    showToast('Arquivo core-zero-avaliacao-jogos.md baixado');
  };

  document.getElementById('btn-copy-md').onclick = async () => {
    await navigator.clipboard.writeText(mdArea.value);
    showToast('Markdown copiado');
  };

  document.getElementById('btn-close-dialog').onclick = () => dialog.close();
}

init();
