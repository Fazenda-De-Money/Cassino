import { ASSET_MANIFEST, SYMBOLS, drawContain, drawCover, loadGameAssets } from './symbols.mjs';
import { SCENES } from './scenes.mjs';
import { TigerAudioEngine } from './audio-engine.mjs';

const canvas = document.getElementById('stage');
const ctx = canvas.getContext('2d');
const audio = new TigerAudioEngine();

const PAYLINES = [
  [[0, 1], [1, 1], [2, 1]], [[0, 0], [1, 0], [2, 0]], [[0, 2], [1, 2], [2, 2]],
  [[0, 0], [1, 1], [2, 2]], [[0, 2], [1, 1], [2, 0]],
];
const STRIP = SYMBOLS.map((s) => s.id);
const BETS = [50, 125, 250, 500, 1000];
let betIdx = 2, balance = 10000, turbo = false;
let reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
let activeScene = SCENES[1], state = 'LOADING', grid = activeScene.grid.map((c) => [...c]);
let spinStopTimes = [0, 0, 0], respinStep = 0, lastFrame = performance.now();
let assets = { backdrops: {}, character: {}, symbols: {}, loadedCount: 0, totalCount: 12 };
const frameTimes = [], petals = Array.from({ length: 14 }, (_, i) => ({ x: (i * 41) % 540, y: (i * 59) % 420, v: 22 + (i % 4) * 9, s: 4 + (i % 3) * 2 }));

const el = (id) => document.getElementById(id);
const fmt = (n) => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' FCRED';
const syncHud = (win = 0) => {
  el('m-balance').textContent = fmt(balance);
  el('m-bet').textContent = fmt(BETS[betIdx]);
  el('m-win').textContent = fmt(win);
  el('eb-out').textContent = JSON.stringify(activeScene.eventBook, null, 2);
  document.querySelectorAll('.scene-btn').forEach((b) => b.classList.toggle('active', b.dataset.id === activeScene.id));
};

const pickCharacterImage = (isFeature) => {
  if (isFeature) return assets.character.golden ?? assets.character.idle;
  if (state === 'SPINNING' || (state === 'WIN_REVEAL' && activeScene.winFcred > 0)) {
    return assets.character.gesture ?? assets.character.idle;
  }
  return assets.character.idle;
};

const drawScene = (now) => {
  const isFeature = state === 'RESPIN_HOLD' || state === 'X10_CELEBRATION' || (state === 'WIN_REVEAL' && activeScene.feature);
  const dt = Math.min(50, now - lastFrame) / 1000;
  lastFrame = now;
  if (!reducedMotion && dt > 0) frameTimes.push(dt * 1000);
  if (frameTimes.length > 180) frameTimes.shift();

  ctx.clearRect(0, 0, 540, 760);
  const bgImg = isFeature ? (assets.backdrops.feature ?? assets.backdrops.base) : assets.backdrops.base;
  if (bgImg) {
    drawCover(ctx, bgImg, 0, 0, 540, 760);
    ctx.fillStyle = isFeature ? 'rgba(42, 14, 4, 0.25)' : 'rgba(12, 16, 22, 0.24)';
    ctx.fillRect(0, 0, 540, 760);
  }

  if (isFeature && !reducedMotion) {
    ctx.save(); ctx.translate(270, 128); ctx.rotate(now * 0.0005);
    ctx.fillStyle = 'rgba(253, 224, 71, 0.14)';
    for (let i = 0; i < 12; i++) {
      ctx.rotate(Math.PI / 6);
      ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-22, -380); ctx.lineTo(22, -380); ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }

  for (const p of petals) {
    if (!reducedMotion) { p.y = (p.y + p.v * dt) % 440; p.x = (p.x + Math.sin(now * 0.002 + p.y) * 0.35 + 540) % 540; }
    ctx.fillStyle = isFeature ? 'rgba(253, 224, 71, 0.72)' : 'rgba(249, 168, 212, 0.72)';
    ctx.beginPath(); ctx.ellipse(p.x, p.y, p.s, p.s * 0.55, 0.5, 0, Math.PI * 2); ctx.fill();
  }

  const charImg = pickCharacterImage(isFeature);
  const bob = reducedMotion ? 0 : Math.sin(now * (isFeature ? 0.007 : 0.003)) * (state === 'X10_CELEBRATION' ? 6 : 3);
  if (isFeature) {
    const aura = ctx.createRadialGradient(270, 125, 18, 270, 125, 130);
    aura.addColorStop(0, 'rgba(253, 224, 71, 0.42)');
    aura.addColorStop(1, 'rgba(253, 224, 71, 0)');
    ctx.fillStyle = aura; ctx.fillRect(110, 0, 320, 250);
  }
  drawContain(ctx, charImg, 132, 6 + bob, 276, 224, 0);

  // Telhado verde-jade & moldura carmesim-ouro
  const roofGrad = ctx.createLinearGradient(0, 178, 0, 248);
  roofGrad.addColorStop(0, '#1fa66b'); roofGrad.addColorStop(1, '#0b5c39');
  ctx.fillStyle = roofGrad;
  ctx.beginPath();
  ctx.moveTo(20, 222); ctx.quadraticCurveTo(270, 168, 520, 222);
  ctx.lineTo(496, 246); ctx.quadraticCurveTo(270, 200, 44, 246); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#e5b54d'; ctx.lineWidth = 4; ctx.stroke();

  ctx.fillStyle = '#5e0f19';
  ctx.beginPath(); ctx.roundRect(32, 242, 476, 496, 16); ctx.fill();
  ctx.strokeStyle = '#e5b54d'; ctx.lineWidth = 5; ctx.stroke();

  const gx = 68, gy = 266, cw = 130, ch = 148, gap = 7;
  const boardGrad = ctx.createLinearGradient(0, gy, 0, gy + ch * 3 + gap * 2);
  if (isFeature) { boardGrad.addColorStop(0, '#8d3610'); boardGrad.addColorStop(1, '#4c1609'); }
  else { boardGrad.addColorStop(0, '#f8e9c9'); boardGrad.addColorStop(1, '#e6c58b'); }
  ctx.fillStyle = boardGrad;
  ctx.beginPath(); ctx.roundRect(gx - 8, gy - 8, cw * 3 + gap * 2 + 16, ch * 3 + gap * 2 + 16, 12); ctx.fill();
  ctx.strokeStyle = '#c88d2c'; ctx.lineWidth = 3; ctx.stroke();

  ctx.font = '700 12px system-ui,sans-serif'; ctx.textAlign = 'center';
  [[4, 2, 1, 3, 5], [5, 2, 1, 3, 4]].forEach((nums, side) => {
    const mx = side === 0 ? 48 : 492;
    nums.forEach((n, idx) => {
      const my = gy + 44 + idx * 90;
      const lit = (state === 'WIN_REVEAL' || state === 'X10_CELEBRATION') && activeScene.winLines.includes(n);
      ctx.fillStyle = lit ? '#facc15' : '#3a111a';
      ctx.beginPath(); ctx.arc(mx, my, 11, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = lit ? '#451a03' : '#f3d18a'; ctx.fillText(String(n), mx, my + 4);
    });
  });

  ctx.save();
  ctx.beginPath(); ctx.rect(gx, gy, cw * 3 + gap * 2, ch * 3 + gap * 2); ctx.clip();
  const winningCells = new Set();
  if (state === 'WIN_REVEAL' || state === 'X10_CELEBRATION') {
    activeScene.winLines.forEach((ln) => PAYLINES[ln - 1].forEach(([c, r]) => winningCells.add(`${c}:${r}`)));
  }
  for (let c = 0; c < 3; c++) {
    const x = gx + c * (cw + gap);
    const spinning = state === 'SPINNING' && now < spinStopTimes[c];
    const scrollPx = spinning && !reducedMotion ? ((now * 1.1 + c * 95) % ch) : 0;
    for (let r = 0; r < 3; r++) {
      const y = gy + r * (ch + gap);
      const symId = grid[c][r];
      ctx.fillStyle = symId ? (isFeature ? 'rgba(92, 28, 12, 0.65)' : 'rgba(255, 250, 236, 0.72)') : '#28130e';
      ctx.beginPath(); ctx.roundRect(x, y, cw, ch, 10); ctx.fill();
      ctx.strokeStyle = isFeature ? 'rgba(245, 184, 65, 0.35)' : 'rgba(181, 131, 50, 0.45)';
      ctx.lineWidth = 1.5; ctx.stroke();

      if (spinning && !reducedMotion) {
        const idx = (Math.floor(now / 70) + c * 2 + r) % STRIP.length;
        ctx.globalAlpha = 0.88;
        drawContain(ctx, assets.symbols[STRIP[idx]], x, y + scrollPx - ch * 0.3, cw, ch, 8);
        ctx.globalAlpha = 1;
      } else if (symId && assets.symbols[symId]) {
        const isLit = winningCells.has(`${c}:${r}`);
        const pad = isLit ? 3 : 8;
        drawContain(ctx, assets.symbols[symId], x, y, cw, ch, pad);
        if (state === 'RESPIN_HOLD' || isLit) {
          ctx.strokeStyle = '#fde047'; ctx.lineWidth = isLit ? 3.5 : 2.5;
          ctx.strokeRect(x + 2, y + 2, cw - 4, ch - 4);
        }
      }
    }
  }
  ctx.restore();

  if (state === 'WIN_REVEAL' || state === 'X10_CELEBRATION') {
    for (const lineNum of activeScene.winLines) {
      const pts = PAYLINES[lineNum - 1];
      ctx.strokeStyle = '#fde047'; ctx.lineWidth = 5; ctx.beginPath();
      pts.forEach(([c, r], i) => {
        const px = gx + c * (cw + gap) + cw / 2, py = gy + r * (ch + gap) + ch / 2;
        i === 0 ? ctx.moveTo(px, py) : ctx.lineTo(px, py);
      });
      ctx.stroke();
    }
    if (activeScene.x10) {
      ctx.fillStyle = 'rgba(136, 19, 55, 0.94)';
      ctx.beginPath(); ctx.roundRect(190, 444, 160, 74, 16); ctx.fill();
      ctx.strokeStyle = '#fde047'; ctx.lineWidth = 4; ctx.stroke();
      ctx.fillStyle = '#fde047'; ctx.font = '900 42px Georgia,serif'; ctx.textAlign = 'center';
      ctx.fillText('x10', 270, 496);
    }
  }
};

const finishRound = () => {
  grid = activeScene.grid.map((c) => [...c]);
  const won = activeScene.winFcred > 0;
  if (won) { balance += activeScene.winFcred; audio.playWin(activeScene.x10); }
  state = activeScene.x10 ? 'X10_CELEBRATION' : 'WIN_REVEAL';
  el('status-bar').textContent = activeScene.statusText;
  el('status-bar').classList.toggle('win', won);
  el('x10-amount').textContent = fmt(activeScene.winFcred);
  el('x10-banner').classList.toggle('hidden', !activeScene.x10);
  syncHud(activeScene.winFcred);
};

const runScene = (scene = activeScene) => {
  if (state === 'LOADING' || state === 'SPINNING' || state === 'RESPIN_HOLD') return;
  activeScene = scene;
  el('x10-banner').classList.add('hidden');
  el('status-bar').classList.remove('win');
  el('status-bar').textContent = `Girando cena sintética: ${scene.label}…`;
  balance = Math.max(0, balance - BETS[betIdx]);
  syncHud(0);
  audio.playSpinStart();
  if (reducedMotion) return finishRound();

  state = 'SPINNING';
  const base = performance.now();
  const stepMs = turbo ? 180 : 320;
  spinStopTimes = [base + stepMs, base + stepMs * 2, base + stepMs * 3];
  spinStopTimes.forEach((t, col) => setTimeout(() => audio.playReelStop(col), t - base));
  setTimeout(() => {
    if (!scene.respinSteps) return finishRound();
    state = 'RESPIN_HOLD'; audio.playFeatureGong(); respinStep = 0;
    const advanceRespin = () => {
      if (respinStep >= scene.respinSteps.length) return finishRound();
      grid = scene.respinSteps[respinStep++].map((c) => [...c]);
      audio.playStickyLock();
      el('status-bar').textContent = `FEATURE RESPIN STICKY (${respinStep}/${scene.respinSteps.length})…`;
      setTimeout(advanceRespin, turbo ? 360 : 650);
    };
    advanceRespin();
  }, stepMs * 3 + 80);
};

const listEl = el('scene-buttons');
SCENES.forEach((s) => {
  const b = document.createElement('button');
  b.type = 'button'; b.className = 'scene-btn'; b.dataset.id = s.id; b.textContent = s.label;
  b.addEventListener('click', () => runScene(s));
  listEl.appendChild(b);
});

el('btn-spin').addEventListener('click', () => runScene(activeScene));
el('btn-turbo').addEventListener('click', (e) => { turbo = !turbo; e.currentTarget.setAttribute('aria-pressed', String(turbo)); });
el('btn-audio').addEventListener('click', (e) => { audio.setEnabled(!audio.enabled); e.currentTarget.setAttribute('aria-pressed', String(audio.enabled)); });
el('btn-motion').addEventListener('click', (e) => { reducedMotion = !reducedMotion; e.currentTarget.setAttribute('aria-pressed', String(reducedMotion)); });
el('btn-bet-minus').addEventListener('click', () => { betIdx = Math.max(0, betIdx - 1); syncHud(0); });
el('btn-bet-plus').addEventListener('click', () => { betIdx = Math.min(BETS.length - 1, betIdx + 1); syncHud(0); });
el('btn-paytable').addEventListener('click', () => el('paytable-modal').classList.remove('hidden'));
el('btn-close-pt').addEventListener('click', () => el('paytable-modal').classList.add('hidden'));
el('btn-close-x10').addEventListener('click', () => el('x10-banner').classList.add('hidden'));
el('btn-enter').addEventListener('click', () => { el('loading-overlay').classList.add('hidden'); if (state === 'LOADING') state = 'IDLE'; });
window.addEventListener('keydown', (e) => {
  if (e.code === 'Space' && document.activeElement?.tagName !== 'BUTTON') { e.preventDefault(); runScene(activeScene); }
  if (e.code === 'Escape') { el('paytable-modal').classList.add('hidden'); el('x10-banner').classList.add('hidden'); }
});

syncHud(0);
el('load-bar').style.width = '10%';
loadGameAssets(ASSET_MANIFEST, (ratio) => {
  el('load-bar').style.width = `${Math.round(ratio * 100)}%`;
}).then((loaded) => {
  assets = loaded;
  if (state === 'LOADING') state = 'IDLE';
  el('loading-overlay').classList.add('hidden');
});

const tick = (now) => {
  drawScene(now);
  const sorted = [...frameTimes].sort((a, b) => a - b);
  const p50 = sorted[Math.floor(sorted.length * 0.5)] ?? 16.7;
  const p95 = sorted[Math.floor(sorted.length * 0.95)] ?? 16.7;
  const fps = p50 > 0 ? Math.min(60, Math.round(1000 / p50)) : 60;
  window.__T05_TELEMETRY__ = {
    state, sceneId: activeScene.id, bookId: activeScene.eventBook.book_id,
    assetsLoaded: assets.loadedCount, assetsTotal: assets.totalCount,
    fps, frameTimeP50Ms: Number(p50.toFixed(2)), frameTimeP95Ms: Number(p95.toFixed(2)),
    samples: frameTimes.length, triggerScene: (id) => runScene(SCENES.find((s) => s.id === id) ?? activeScene),
    snapScene: (id) => { activeScene = SCENES.find((s) => s.id === id) ?? activeScene; finishRound(); },
  };
  el('telemetry-out').textContent = JSON.stringify({ state, sceneId: activeScene.id, assets: `${assets.loadedCount}/${assets.totalCount}`, fps, p50Ms: window.__T05_TELEMETRY__.frameTimeP50Ms }, null, 2);
  requestAnimationFrame(tick);
};
requestAnimationFrame(tick);
