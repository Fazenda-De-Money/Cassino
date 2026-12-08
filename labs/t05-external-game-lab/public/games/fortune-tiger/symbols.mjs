export const SYMBOLS = [
  { id: 'WILD', name: 'Wild (Tigre)', payout: 250, ring: '#ffd86b', bg: '#5a131c' },
  { id: 'INGOT', name: 'Lingote de Ouro', payout: 100, ring: '#fbbf24', bg: '#3e1848' },
  { id: 'JADE', name: 'Ornamento de Jade', payout: 25, ring: '#34d399', bg: '#0c3b2e' },
  { id: 'POUCH', name: 'Bolsa da Fortuna', payout: 10, ring: '#f59e0b', bg: '#5e161d' },
  { id: 'ENVELOPE', name: 'Envelope Vermelho', payout: 8, ring: '#fb7185', bg: '#68111c' },
  { id: 'FIRECRACKER', name: 'Fogos Festivos', payout: 5, ring: '#f87171', bg: '#45151a' },
  { id: 'ORANGE', name: 'Tangerina Dourada', payout: 3, ring: '#fdba74', bg: '#223823' },
];

const drawCardBase = (ctx, ring, bg) => {
  const g = ctx.createRadialGradient(96, 84, 16, 128, 128, 118);
  g.addColorStop(0, bg);
  g.addColorStop(1, '#120a10');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.roundRect(14, 14, 228, 228, 34);
  ctx.fill();
  ctx.lineWidth = 7;
  ctx.strokeStyle = ring;
  ctx.stroke();
};

const drawGlyph = {
  WILD(ctx) {
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath(); ctx.arc(82, 74, 20, 0, Math.PI * 2); ctx.arc(174, 74, 20, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath(); ctx.arc(128, 116, 56, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#572608'; ctx.lineWidth = 5; ctx.stroke();
    ctx.fillStyle = '#0d1418';
    ctx.beginPath(); ctx.roundRect(84, 96, 38, 22, 6); ctx.roundRect(134, 96, 38, 22, 6); ctx.fill();
    ctx.strokeStyle = '#ffd86b'; ctx.lineWidth = 3; ctx.stroke();
    ctx.fillStyle = '#7f1d1d'; ctx.beginPath(); ctx.roundRect(54, 164, 148, 42, 12); ctx.fill();
    ctx.strokeStyle = '#ffd86b'; ctx.lineWidth = 4; ctx.stroke();
    ctx.fillStyle = '#fde047'; ctx.font = '900 28px Georgia,serif'; ctx.textAlign = 'center';
    ctx.fillText('WILD', 128, 195);
  },
  INGOT(ctx) {
    ctx.fillStyle = '#6b21a8'; ctx.beginPath(); ctx.roundRect(48, 144, 160, 48, 18); ctx.fill();
    const g = ctx.createLinearGradient(52, 76, 204, 152);
    g.addColorStop(0, '#fef08a'); g.addColorStop(0.5, '#f59e0b'); g.addColorStop(1, '#b45309');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.moveTo(46, 98); ctx.quadraticCurveTo(128, 134, 210, 98);
    ctx.lineTo(186, 154); ctx.quadraticCurveTo(128, 168, 70, 154); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fde047'; ctx.beginPath(); ctx.ellipse(128, 96, 46, 22, 0, 0, Math.PI * 2); ctx.fill();
  },
  JADE(ctx) {
    const g = ctx.createRadialGradient(116, 108, 12, 128, 128, 76);
    g.addColorStop(0, '#6ee7b7'); g.addColorStop(1, '#047857');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(128, 128, 68, 0, Math.PI * 2); ctx.fill();
    ctx.lineWidth = 8; ctx.strokeStyle = '#fbbf24'; ctx.stroke();
    ctx.fillStyle = '#0c3b2e'; ctx.beginPath(); ctx.roundRect(108, 108, 40, 40, 6); ctx.fill(); ctx.stroke();
  },
  POUCH(ctx) {
    ctx.fillStyle = '#dc2626';
    ctx.beginPath(); ctx.ellipse(128, 148, 60, 52, 0, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.moveTo(96, 94); ctx.lineTo(160, 94); ctx.lineTo(148, 62); ctx.lineTo(108, 62); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(92, 100); ctx.lineTo(164, 100); ctx.stroke();
    ctx.fillStyle = '#fde047'; ctx.font = '900 42px serif'; ctx.textAlign = 'center'; ctx.fillText('福', 128, 164);
  },
  ENVELOPE(ctx) {
    ctx.fillStyle = '#dc2626'; ctx.beginPath(); ctx.roundRect(68, 56, 120, 146, 14); ctx.fill();
    ctx.strokeStyle = '#fbbf24'; ctx.lineWidth = 5; ctx.stroke();
    ctx.fillStyle = '#b91c1c'; ctx.beginPath(); ctx.moveTo(68, 72); ctx.lineTo(128, 124); ctx.lineTo(188, 72); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#fbbf24'; ctx.beginPath(); ctx.arc(128, 126, 24, 0, Math.PI * 2); ctx.fill();
  },
  FIRECRACKER(ctx) {
    for (const [dx, rot] of [[-28, -0.14], [0, 0], [28, 0.14]]) {
      ctx.save(); ctx.translate(128 + dx, 134); ctx.rotate(rot);
      ctx.fillStyle = '#ef4444'; ctx.beginPath(); ctx.roundRect(-14, -50, 28, 100, 8); ctx.fill();
      ctx.fillStyle = '#fbbf24'; ctx.fillRect(-14, -36, 28, 10); ctx.fillRect(-14, 24, 28, 10);
      ctx.restore();
    }
    ctx.fillStyle = '#fde047'; ctx.beginPath(); ctx.arc(128, 60, 12, 0, Math.PI * 2); ctx.fill();
  },
  ORANGE(ctx) {
    ctx.fillStyle = '#16a34a'; ctx.beginPath(); ctx.ellipse(152, 72, 28, 12, -0.45, 0, Math.PI * 2); ctx.fill();
    const g = ctx.createRadialGradient(110, 118, 12, 128, 140, 62);
    g.addColorStop(0, '#fed7aa'); g.addColorStop(0.45, '#f97316'); g.addColorStop(1, '#c2410c');
    ctx.fillStyle = g; ctx.beginPath(); ctx.arc(128, 142, 58, 0, Math.PI * 2); ctx.fill();
  },
};

export const buildSymbolAtlas = () => {
  const atlas = {};
  for (const sym of SYMBOLS) {
    const c = document.createElement('canvas');
    c.width = 256; c.height = 256;
    const ctx = c.getContext('2d');
    drawCardBase(ctx, sym.ring, sym.bg);
    drawGlyph[sym.id](ctx);
    atlas[sym.id] = c;
  }
  return atlas;
};
