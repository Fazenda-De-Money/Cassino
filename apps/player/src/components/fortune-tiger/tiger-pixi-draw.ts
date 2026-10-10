import type { Container as PixiContainer, Graphics as PixiGraphics } from "pixi.js";
import { TIGER_PAYLINES } from "@/lib/fortune-tiger/engine";

export const SCENE_W = 432;
export const SCENE_H = 936;

export const REEL_X = [56, 166, 276] as const;
export const REEL_W = 100;
export const CELL_H = 104;
export const REEL_ROWS = 3;
export const REEL_TOP_Y = 336;
export const REEL_H = REEL_ROWS * CELL_H; // 312 (336..648)

export function buildTigerCabinetFrame(
  PIXI: typeof import("pixi.js"),
  parent: PixiContainer,
): {
  paylineOrbs: PixiGraphics[];
  x10Badge: PixiContainer;
  x10Halo: PixiGraphics;
  marqueeBulbs: PixiGraphics[];
} {
  const frame = new PIXI.Graphics();

  // Sombra + gabinete imperial carmesim com borda dupla 24K + telhado pagode em jade e ouro
  frame.roundRect(14, 306, 404, 366, 22).fill({ color: 0x090203, alpha: 0.78 });
  frame.roundRect(18, 310, 396, 358, 20).fill({ color: 0x2b080c, alpha: 0.98 }).stroke({ width: 4, color: 0xe8b94a });
  frame.roundRect(24, 316, 384, 346, 15).stroke({ width: 1.5, color: 0x7a4d19 });
  frame.roundRect(21, 313, 390, 352, 17).stroke({ width: 1, color: 0xfde68a, alpha: 0.45 });

  // Beiral de telhado pagode verde-jade + ouro por cima da base do Tigre (y: 280..332)
  frame
    .moveTo(26, 326)
    .quadraticCurveTo(84, 294, 154, 306)
    .quadraticCurveTo(216, 266, 278, 306)
    .quadraticCurveTo(348, 294, 406, 326)
    .lineTo(392, 336)
    .lineTo(40, 336)
    .closePath()
    .fill(0x0b4f3a)
    .stroke({ width: 2.8, color: 0xe8b94a });

  frame
    .moveTo(42, 322)
    .quadraticCurveTo(216, 278, 390, 322)
    .stroke({ width: 1.6, color: 0xfef08a, alpha: 0.5 });

  // Poços dos 3 cilindros em pergaminho claro com recessos gravados
  for (let c = 0; c < 3; c++) {
    const x = REEL_X[c]!;
    frame
      .roundRect(x - 3, REEL_TOP_Y - 3, REEL_W + 6, REEL_H + 6, 11)
      .fill(0x3a140d)
      .stroke({ width: 2.2, color: 0xe8b94a });
    frame.roundRect(x, REEL_TOP_Y, REEL_W, REEL_H, 8).fill(0xf7ebd1);

    for (let r = 0; r < REEL_ROWS; r++) {
      const cy = REEL_TOP_Y + r * CELL_H + CELL_H / 2;
      const cx = x + REEL_W / 2;
      frame.circle(cx, cy, 24).stroke({ width: 1.2, color: 0xd4b67c, alpha: 0.35 });
      if (r > 0) {
        frame.rect(x + 6, REEL_TOP_Y + r * CELL_H, REEL_W - 12, 1.5).fill({ color: 0xc5a264, alpha: 0.35 });
      }
    }
  }

  // Divisórias verticais metálicas entre as 3 colunas
  for (const divX of [158, 268]) {
    frame.roundRect(divX, REEL_TOP_Y + 4, 6, REEL_H - 8, 3).fill(0xa97622).stroke({ width: 1, color: 0xfde68a });
  }

  // Placa Marquee dedicada (y: 678..722) acima do console acoplado
  frame
    .roundRect(28, 678, 376, 44, 12)
    .fill({ color: 0x1e0609, alpha: 0.96 })
    .stroke({ width: 2.2, color: 0xe8b94a });
  frame.roundRect(33, 682, 366, 36, 9).stroke({ width: 1, color: 0x10b981, alpha: 0.65 });
  frame.circle(44, 700, 5).fill(0x10b981).stroke({ width: 1.5, color: 0xfde68a });
  frame.circle(388, 700, 5).fill(0x10b981).stroke({ width: 1.5, color: 0xfde68a });

  parent.addChild(frame);

  // 5 orbes de linha de pagamento na borda esquerda e espelhados na direita
  const paylineOrbs: PixiGraphics[] = [];
  const lineOrbY = [492, 388, 596, 440, 544] as const;
  for (let i = 0; i < 5; i++) {
    const gy = lineOrbY[i]!;
    for (const gx of [38, 394] as const) {
      const g = new PIXI.Graphics();
      g.circle(0, 0, 9.5).fill(0x2b080c).stroke({ width: 1.8, color: 0xe8b94a });
      g.circle(0, 0, 5).fill(0x7a1d24);
      g.position.set(gx, gy);
      const label = new PIXI.Text({
        text: String(i + 1),
        style: { fill: 0xfef08a, fontSize: 9.5, fontWeight: "900", fontFamily: "system-ui, sans-serif" },
      });
      label.anchor.set(0.5);
      g.addChild(label);
      parent.addChild(g);
      paylineOrbs.push(g);
    }
  }

  // Medalhão ×10 central no frontão (y = 304)
  const x10Halo = new PIXI.Graphics().circle(0, 0, 34).fill({ color: 0xfacc15, alpha: 0.65 });
  x10Halo.blendMode = "add";
  x10Halo.position.set(216, 304);
  x10Halo.alpha = 0;
  parent.addChild(x10Halo);

  const x10Badge = new PIXI.Container();
  x10Badge.position.set(216, 304);
  const badgeGfx = new PIXI.Graphics();
  badgeGfx.roundRect(-30, -16, 60, 32, 16).fill(0x450a0a).stroke({ width: 2.4, color: 0xfde047 });
  badgeGfx.roundRect(-27, -13, 54, 26, 13).stroke({ width: 1, color: 0x34d399, alpha: 0.7 });
  const badgeTxt = new PIXI.Text({
    text: "×10",
    style: { fill: 0xfef08a, fontSize: 15, fontWeight: "900", fontFamily: "system-ui, sans-serif" },
  });
  badgeTxt.anchor.set(0.5);
  x10Badge.addChild(badgeGfx, badgeTxt);
  parent.addChild(x10Badge);

  // 24 lâmpadas LED douradas ao redor do gabinete 3×3
  const bulbCoords: readonly (readonly [number, number])[] = [
    [60, 320], [116, 314], [172, 306], [260, 306], [316, 314], [372, 320],
    [404, 346], [404, 412], [404, 492], [404, 572], [404, 638],
    [372, 661], [316, 661], [260, 661], [204, 661], [148, 661], [92, 661], [54, 661],
    [28, 638], [28, 572], [28, 492], [28, 412], [28, 346], [216, 678],
  ];
  const marqueeBulbs: PixiGraphics[] = [];
  for (const [bx, by] of bulbCoords) {
    const bulb = new PIXI.Graphics();
    bulb.circle(0, 0, 4.0).fill({ color: 0xfef08a, alpha: 0.92 });
    bulb.circle(0, 0, 1.9).fill({ color: 0xffffff, alpha: 0.95 });
    bulb.blendMode = "add";
    bulb.position.set(bx, by);
    parent.addChild(bulb);
    marqueeBulbs.push(bulb);
  }

  return { paylineOrbs, x10Badge, x10Halo, marqueeBulbs };
}

export function buildTigerReelShade(PIXI: typeof import("pixi.js"), parent: PixiContainer): void {
  const shade = new PIXI.Graphics();
  for (let c = 0; c < 3; c++) {
    const x = REEL_X[c]!;
    const steps = 6;
    for (let s = 0; s < steps; s++) {
      const alpha = 0.3 * Math.pow(1 - s / steps, 1.8);
      shade.rect(x, REEL_TOP_Y + s * 6, REEL_W, 6).fill({ color: 0x1a0806, alpha });
      shade.rect(x, REEL_TOP_Y + REEL_H - (s + 1) * 6, REEL_W, 6).fill({ color: 0x1a0806, alpha });
    }
    shade.rect(x + 4, REEL_TOP_Y + REEL_H * 0.43, REEL_W - 8, 22).fill({ color: 0xffffff, alpha: 0.08 });
  }
  parent.addChild(shade);
}

export function drawTigerLockedCells(
  g: PixiGraphics,
  lockedKeys: readonly string[],
  newlyLockedKeys: readonly string[],
  pulse: number,
): void {
  g.clear();
  if (lockedKeys.length === 0) return;
  const freshSet = new Set(newlyLockedKeys);
  for (const key of lockedKeys) {
    const [cs, rs] = key.split(":");
    const c = Number(cs);
    const r = Number(rs);
    const x = REEL_X[c];
    if (x === undefined || Number.isNaN(r)) continue;
    const y = REEL_TOP_Y + r * CELL_H;
    const isFresh = freshSet.has(key);
    g.roundRect(x + 4, y + 4, REEL_W - 8, CELL_H - 8, 10).stroke({
      width: isFresh ? 4 + pulse * 1.6 : 2.5,
      color: isFresh ? 0xfef08a : 0xf59e0b,
      alpha: isFresh ? 0.95 : 0.78,
    });
  }
}

export function drawTigerPaylines(
  g: PixiGraphics,
  winningLines: readonly number[],
  pulse: number,
): void {
  g.clear();
  if (winningLines.length === 0) return;

  for (const lineNum of winningLines) {
    const rows = TIGER_PAYLINES[lineNum - 1];
    if (!rows) continue;
    const pts = rows.map((r, c) => ({
      x: REEL_X[c]! + REEL_W / 2,
      y: REEL_TOP_Y + r * CELL_H + CELL_H / 2,
    }));

    g.moveTo(pts[0]!.x, pts[0]!.y)
      .lineTo(pts[1]!.x, pts[1]!.y)
      .lineTo(pts[2]!.x, pts[2]!.y)
      .stroke({ width: 7 + pulse * 3, color: 0xef4444, alpha: 0.42 });

    g.moveTo(pts[0]!.x, pts[0]!.y)
      .lineTo(pts[1]!.x, pts[1]!.y)
      .lineTo(pts[2]!.x, pts[2]!.y)
      .stroke({ width: 3.2, color: 0xfde047, alpha: 0.96 });

    for (const pt of pts) {
      g.circle(pt.x, pt.y, 40 + pulse * 4).stroke({ width: 2.6, color: 0xfacc15, alpha: 0.88 });
    }
  }
}

export function buildTigerConsoleApron(PIXI: typeof import("pixi.js"), parent: PixiContainer): void {
  const grad = new PIXI.FillGradient({
    type: "linear",
    start: { x: 0, y: 0 },
    end: { x: 0, y: 1 },
    colorStops: [
      { offset: 0, color: "rgba(22, 4, 6, 0)" },
      { offset: 0.45, color: "rgba(22, 4, 6, 0.78)" },
      { offset: 1, color: "rgba(20, 4, 6, 0.99)" },
    ],
  });
  const apron = new PIXI.Graphics();
  apron.rect(0, 740, SCENE_W, 196).fill(grad);
  parent.addChild(apron);
}
