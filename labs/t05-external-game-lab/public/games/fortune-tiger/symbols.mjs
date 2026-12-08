export const ASSET_MANIFEST = {
  backdrops: {
    base: '/games/fortune-tiger/art/backdrop.webp',
    feature: '/games/fortune-tiger/art/backdrop-gold.webp',
  },
  character: {
    idle: '/games/fortune-tiger/art/idle.webp',
    gesture: '/games/fortune-tiger/art/gesture.webp',
    golden: '/games/fortune-tiger/art/golden.webp',
  },
  symbols: {
    WILD: '/games/fortune-tiger/art/symbols/tiger-wild.webp',
    INGOT: '/games/fortune-tiger/art/symbols/gold-ingot.webp',
    JADE: '/games/fortune-tiger/art/symbols/jade-amulet.webp',
    POUCH: '/games/fortune-tiger/art/symbols/fortune-pouch.webp',
    ENVELOPE: '/games/fortune-tiger/art/symbols/red-envelope.webp',
    FIRECRACKER: '/games/fortune-tiger/art/symbols/firecrackers.webp',
    ORANGE: '/games/fortune-tiger/art/symbols/tangerine.webp',
  },
};

export const SYMBOLS = [
  { id: 'WILD', name: 'Wild (Tigre)', payout: 250, src: ASSET_MANIFEST.symbols.WILD },
  { id: 'INGOT', name: 'Lingote de Ouro', payout: 100, src: ASSET_MANIFEST.symbols.INGOT },
  { id: 'JADE', name: 'Ornamento de Jade', payout: 25, src: ASSET_MANIFEST.symbols.JADE },
  { id: 'POUCH', name: 'Bolsa da Fortuna', payout: 10, src: ASSET_MANIFEST.symbols.POUCH },
  { id: 'ENVELOPE', name: 'Envelope Vermelho', payout: 8, src: ASSET_MANIFEST.symbols.ENVELOPE },
  { id: 'FIRECRACKER', name: 'Fogos Festivos', payout: 5, src: ASSET_MANIFEST.symbols.FIRECRACKER },
  { id: 'ORANGE', name: 'Tangerina Dourada', payout: 3, src: ASSET_MANIFEST.symbols.ORANGE },
];

export const loadImage = (src) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = async () => {
      try { await img.decode(); } catch {}
      resolve(img);
    };
    img.onerror = () => reject(new Error(`Falha ao carregar asset: ${src}`));
    img.src = src;
  });

export const loadGameAssets = async (manifest = ASSET_MANIFEST, onProgress) => {
  const entries = [
    ...Object.entries(manifest.backdrops).map(([k, src]) => ['backdrops', k, src]),
    ...Object.entries(manifest.character).map(([k, src]) => ['character', k, src]),
    ...Object.entries(manifest.symbols).map(([k, src]) => ['symbols', k, src]),
  ];
  const bundle = { backdrops: {}, character: {}, symbols: {}, loadedCount: 0, totalCount: entries.length };
  await Promise.all(
    entries.map(async ([group, key, src]) => {
      const img = await loadImage(src);
      bundle[group][key] = img;
      bundle.loadedCount += 1;
      if (onProgress) onProgress(bundle.loadedCount / bundle.totalCount);
    }),
  );
  return bundle;
};

export const drawCover = (ctx, img, x, y, w, h) => {
  if (!img?.naturalWidth) return;
  const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
  const dw = img.naturalWidth * scale;
  const dh = img.naturalHeight * scale;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
};

export const drawContain = (ctx, img, x, y, w, h, pad = 0) => {
  if (!img?.naturalWidth) return;
  const aw = Math.max(1, w - pad * 2);
  const ah = Math.max(1, h - pad * 2);
  const scale = Math.min(aw / img.naturalWidth, ah / img.naturalHeight);
  const dw = img.naturalWidth * scale;
  const dh = img.naturalHeight * scale;
  ctx.drawImage(img, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
};
