import type { Container as PixiContainer, Graphics as PixiGraphics } from "pixi.js";
import { PAYLINES_3X3 } from "@/lib/guardian-lynx-14d/symbols";

export const SCENE_W = 432;
export const SCENE_H = 936;

export const REEL_X = [56, 169, 282] as const;
export const REEL_W = 94;
export const CELL_H = 136;
export const REEL_ROWS = 3;
export const REEL_TOP_Y = 236;

export const LEFT_MEDALLION_LINES = [4, 2, 1, 3, 5] as const;
export const RIGHT_MEDALLION_LINES = [5, 2, 1, 3, 4] as const;

export function buildLynxTempleFrame(
  PIXI: typeof import("pixi.js"),
  parent: PixiContainer,
): { paylineMedallions: { lineNum: number; gfx: PixiGraphics }[]; headerCrestGem: PixiGraphics } {
  const frame = new PIXI.Graphics();

  // Moldura arquitetônica Templo de Jade & Ouro Escovado (#0B1411, #11241D, #0A5B3F, #D9B56A)
  frame.roundRect(18, 214, 396, 446, 18).fill({ color: 0x0b1411, alpha: 0.94 }).stroke({ width: 3.2, color: 0xd9b56a });
  frame.roundRect(24, 220, 384, 434, 14).stroke({ width: 1.4, color: 0x2b483a });

  // Pilares laterais em jade profundo para medalhões numerados 1–5
  frame.roundRect(24, 226, 26, 422, 8).fill(0x0a5b3f).stroke({ width: 1.5, color: 0xd9b56a });
  frame.roundRect(382, 226, 26, 422, 8).fill(0x0a5b3f).stroke({ width: 1.5, color: 0xd9b56a });

  // Viga superior de jade escuro com cantoneiras chanfradas douradas
  frame.roundRect(14, 208, 404, 22, 10).fill(0x11241d).stroke({ width: 2.2, color: 0xd9b56a });
  frame.moveTo(14, 220).quadraticCurveTo(32, 192, 62, 212).closePath().fill(0xd9b56a).stroke({ width: 1.2, color: 0xf5e4c6 });
  frame.moveTo(418, 220).quadraticCurveTo(400, 192, 370, 212).closePath().fill(0xd9b56a).stroke({ width: 1.2, color: 0xf5e4c6 });

  // Três tambores em fundo jade fosco (#11241D / #0E1D17) com contorno fino dourado
  for (let c = 0; c < 3; c++) {
    const x = REEL_X[c]!;
    const h = REEL_ROWS * CELL_H;
    frame.roundRect(x - 3, REEL_TOP_Y - 3, REEL_W + 6, h + 6, 10).fill(0x09130f).stroke({ width: 2, color: 0xd9b56a });
    frame.roundRect(x, REEL_TOP_Y, REEL_W, h, 8).fill(0x11241d);
    for (let r = 1; r < REEL_ROWS; r++) {
      frame.rect(x + 6, REEL_TOP_Y + r * CELL_H, REEL_W - 12, 1.5).fill({ color: 0x2b483a, alpha: 0.85 });
    }
  }

  // Divisórias verticais em ouro escovado discreto
  for (const divX of [157, 269]) {
    frame.roundRect(divX, REEL_TOP_Y + 2, 7, REEL_ROWS * CELL_H - 4, 3.5).fill(0x142c23).stroke({ width: 1.2, color: 0xd9b56a });
  }

  // Faixa de estado inferior em jade escuro com volutas douradas
  frame.roundRect(22, 668, 388, 46, 13).fill({ color: 0x11241d, alpha: 0.96 }).stroke({ width: 2.2, color: 0xd9b56a });
  frame.roundRect(28, 673, 376, 36, 9).stroke({ width: 1, color: 0x2b483a });
  frame.circle(32, 691, 6.5).fill(0x0a5b3f).stroke({ width: 1.5, color: 0xd9b56a });
  frame.circle(400, 691, 6.5).fill(0x0a5b3f).stroke({ width: 1.5, color: 0xd9b56a });

  parent.addChild(frame);

  const paylineMedallions: { lineNum: number; gfx: PixiGraphics }[] = [];
  const rowOffsets = [274, 356, 440, 524, 606] as const;

  rowOffsets.forEach((gy, idx) => {
    const pairs: readonly [number, number][] = [
      [37, LEFT_MEDALLION_LINES[idx]!],
      [395, RIGHT_MEDALLION_LINES[idx]!],
    ];
    for (const [gx, lineNum] of pairs) {
      const g = new PIXI.Graphics();
      g.circle(0, 0, 10.5).fill(0x0b1411).stroke({ width: 1.8, color: 0xd9b56a });
      g.circle(0, 0, 6).fill(0x0a5b3f);
      g.position.set(gx, gy);
      const label = new PIXI.Text({
        text: String(lineNum),
        style: { fill: 0xf5f7f4, fontSize: 10.5, fontWeight: "800", fontFamily: "system-ui, sans-serif" },
      });
      label.anchor.set(0.5);
      g.addChild(label);
      parent.addChild(g);
      paylineMedallions.push({ lineNum, gfx: g });
    }
  });

  const headerCrestGem = new PIXI.Graphics();
  headerCrestGem.poly([0, -10, 8, 0, 0, 10, -8, 0]).fill(0x10c27a).stroke({ width: 1.6, color: 0xd9b56a });
  headerCrestGem.position.set(216, 218);
  parent.addChild(headerCrestGem);

  return { paylineMedallions, headerCrestGem };
}

export function buildLynxReelShade(PIXI: typeof import("pixi.js"), parent: PixiContainer): void {
  const shade = new PIXI.Graphics();
  for (let c = 0; c < 3; c++) {
    const x = REEL_X[c]!;
    const h = REEL_ROWS * CELL_H;
    const steps = 6;
    for (let s = 0; s < steps; s++) {
      const alpha = 0.34 * Math.pow(1 - s / steps, 1.8);
      shade.rect(x, REEL_TOP_Y + s * 6, REEL_W, 6).fill({ color: 0x060b09, alpha });
      shade.rect(x, REEL_TOP_Y + h - (s + 1) * 6, REEL_W, 6).fill({ color: 0x060b09, alpha });
    }
    shade.rect(x + 4, REEL_TOP_Y + h * 0.42, REEL_W - 8, 22).fill({ color: 0x10c27a, alpha: 0.05 });
  }
  parent.addChild(shade);
}

export function buildSolarAuraRays(PIXI: typeof import("pixi.js")): PixiGraphics {
  const rays = new PIXI.Graphics();
  const spokes = 14;
  for (let i = 0; i < spokes; i++) {
    const a0 = (i * Math.PI * 2) / spokes;
    const a1 = a0 + 0.12;
    const r = 185;
    rays
      .moveTo(0, 0)
      .lineTo(Math.cos(a0) * r, Math.sin(a0) * r)
      .lineTo(Math.cos(a1) * r, Math.sin(a1) * r)
      .closePath()
      .fill({ color: i % 2 === 0 ? 0xd9b56a : 0x10c27a, alpha: 0.24 });
  }
  rays.blendMode = "add";
  return rays;
}

export function drawLynxWinningLines(
  g: PixiGraphics,
  winningLines: readonly number[],
  pulse: number,
  fullGridSurge: boolean,
): void {
  g.clear();
  if (winningLines.length === 0) return;

  if (fullGridSurge) {
    g.roundRect(48, REEL_TOP_Y - 8, 336, REEL_ROWS * CELL_H + 16, 14).stroke({
      width: 4.5 + pulse * 1.5,
      color: 0xd9b56a,
      alpha: 0.65,
    });
    g.roundRect(52, REEL_TOP_Y - 4, 328, REEL_ROWS * CELL_H + 8, 11).stroke({
      width: 2,
      color: 0x10c27a,
      alpha: 0.9,
    });
  }

  for (const lineNum of winningLines) {
    const rows = PAYLINES_3X3[lineNum - 1];
    if (!rows) continue;
    const pts = rows.map((r, c) => ({
      x: REEL_X[c]! + REEL_W / 2,
      y: REEL_TOP_Y + r * CELL_H + CELL_H / 2,
    }));

    g.moveTo(pts[0]!.x, pts[0]!.y)
      .lineTo(pts[1]!.x, pts[1]!.y)
      .lineTo(pts[2]!.x, pts[2]!.y)
      .stroke({ width: 6 + pulse * 1.5, color: 0xd9b56a, alpha: 0.34 });

    g.moveTo(pts[0]!.x, pts[0]!.y)
      .lineTo(pts[1]!.x, pts[1]!.y)
      .lineTo(pts[2]!.x, pts[2]!.y)
      .stroke({ width: 2.6, color: 0x10c27a, alpha: 0.92 });

    for (const pt of pts) {
      g.circle(pt.x, pt.y, 40 + pulse * 2.5).stroke({ width: 2, color: 0xd9b56a, alpha: 0.85 });
    }
  }
}
