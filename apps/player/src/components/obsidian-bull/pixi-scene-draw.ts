import type { Container as PixiContainer, Graphics as PixiGraphics } from "pixi.js";
import { PAYLINES_343 } from "@/lib/obsidian-bull/symbols";

export const SCENE_W = 432;
export const SCENE_H = 936;

export const REEL_X = [58, 169, 280] as const;
export const REEL_W = 94;
export const CELL_H = 98;
export const REEL_ROWS = [3, 4, 3] as const;
export const REEL_TOP_Y = [153, 104, 153] as const;

export function buildArchitecturalFrame(
  PIXI: typeof import("pixi.js"),
  parent: PixiContainer,
): { paylineGems: PixiGraphics[]; headerGem: PixiGraphics } {
  const frame = new PIXI.Graphics();

  // Moldura assimétrica 3-4-3 em bronze escuro e filetes dourados
  frame.roundRect(18, 138, 396, 326, 20).fill({ color: 0x17130f, alpha: 0.94 }).stroke({ width: 3.5, color: 0xd4a448 });
  frame.roundRect(156, 86, 120, 424, 18).fill({ color: 0x17130f, alpha: 0.96 }).stroke({ width: 3.5, color: 0xe3b85d });
  frame.roundRect(24, 144, 384, 314, 15).stroke({ width: 1.5, color: 0x6f5120 });

  // Frontão esculpido com chifres de bronze no topo do cilindro central
  frame.moveTo(154, 92).quadraticCurveTo(216, 48, 278, 92).lineTo(266, 104).quadraticCurveTo(216, 74, 166, 104).closePath();
  frame.fill(0xc4933b).stroke({ width: 2, color: 0xf7d889 });
  frame.moveTo(146, 86).quadraticCurveTo(132, 60, 154, 48).quadraticCurveTo(148, 70, 168, 84).closePath().fill(0xd9ab4e);
  frame.moveTo(286, 86).quadraticCurveTo(300, 60, 278, 48).quadraticCurveTo(284, 70, 264, 84).closePath().fill(0xd9ab4e);

  for (let c = 0; c < 3; c++) {
    const x = REEL_X[c]!;
    const y = REEL_TOP_Y[c]!;
    const h = REEL_ROWS[c]! * CELL_H;
    frame.roundRect(x - 3, y - 3, REEL_W + 6, h + 6, 12).fill(0x2a1f10).stroke({ width: 2.2, color: 0xd9aa4c });
    frame.roundRect(x, y, REEL_W, h, 9).fill(0xf3e6c8);
    for (let r = 1; r < REEL_ROWS[c]!; r++) {
      frame.rect(x + 6, y + r * CELL_H, REEL_W - 12, 1.5).fill({ color: 0xb99a62, alpha: 0.35 });
    }
  }

  for (const divX of [157, 268]) {
    frame.roundRect(divX, 146, 7, 310, 3.5).fill(0x9b6f27).stroke({ width: 1, color: 0xf6d482 });
  }

  // Barra informativa abaixo do cilindro central
  frame.roundRect(30, 514, 372, 40, 12).fill({ color: 0x111716, alpha: 0.94 }).stroke({ width: 2.2, color: 0xd9aa4c });
  frame.roundRect(35, 518, 362, 32, 9).stroke({ width: 1, color: 0x2d8b62, alpha: 0.7 });
  frame.circle(44, 534, 5.5).fill(0x23c47b).stroke({ width: 1.5, color: 0xf7d889 });
  frame.circle(388, 534, 5.5).fill(0x23c47b).stroke({ width: 1.5, color: 0xf7d889 });

  parent.addChild(frame);

  const paylineGems: PixiGraphics[] = [];
  for (let i = 0; i < 10; i++) {
    const isLeft = i < 5;
    const gx = isLeft ? 39 : 393;
    const gy = 176 + (i % 5) * 62;
    const g = new PIXI.Graphics();
    g.circle(0, 0, 9).fill(0x2b2214).stroke({ width: 1.6, color: 0xc59540 });
    g.circle(0, 0, 4.5).fill(0x1e6b4a);
    g.position.set(gx, gy);
    const label = new PIXI.Text({
      text: String(i + 1),
      style: { fill: 0xf7e4ae, fontSize: 9.5, fontWeight: "800", fontFamily: "system-ui, sans-serif" },
    });
    label.anchor.set(0.5);
    g.addChild(label);
    parent.addChild(g);
    paylineGems.push(g);
  }

  const headerGem = new PIXI.Graphics();
  headerGem.poly([0, -13, 10, 0, 0, 13, -10, 0]).fill(0x24d184).stroke({ width: 2, color: 0xfae198 });
  headerGem.position.set(216, 76);
  parent.addChild(headerGem);

  return { paylineGems, headerGem };
}

export function buildReelCylinderShade(PIXI: typeof import("pixi.js"), parent: PixiContainer): void {
  const shade = new PIXI.Graphics();
  for (let c = 0; c < 3; c++) {
    const x = REEL_X[c]!;
    const y = REEL_TOP_Y[c]!;
    const h = REEL_ROWS[c]! * CELL_H;
    const steps = 6;
    for (let s = 0; s < steps; s++) {
      const alpha = 0.34 * Math.pow(1 - s / steps, 1.8);
      shade.rect(x, y + s * 6, REEL_W, 6).fill({ color: 0x1a1208, alpha });
      shade.rect(x, y + h - (s + 1) * 6, REEL_W, 6).fill({ color: 0x1a1208, alpha });
    }
    shade.rect(x + 4, y + h * 0.42, REEL_W - 8, 22).fill({ color: 0xffffff, alpha: 0.08 });
  }
  parent.addChild(shade);
}

export function buildAuraRays(PIXI: typeof import("pixi.js")): PixiGraphics {
  const rays = new PIXI.Graphics();
  const spokes = 12;
  for (let i = 0; i < spokes; i++) {
    const a0 = (i * Math.PI * 2) / spokes;
    const a1 = a0 + 0.14;
    const r = 185;
    rays
      .moveTo(0, 0)
      .lineTo(Math.cos(a0) * r, Math.sin(a0) * r)
      .lineTo(Math.cos(a1) * r, Math.sin(a1) * r)
      .closePath()
      .fill({ color: i % 2 === 0 ? 0xf2c04c : 0x25d383, alpha: 0.24 });
  }
  rays.blendMode = "add";
  return rays;
}

export function buildFloorBlendAndShadow(PIXI: typeof import("pixi.js"), underBull: PixiContainer, overBull: PixiContainer): void {
  const shadow = new PIXI.Graphics();
  shadow.ellipse(SCENE_W / 2, 822, 134, 22).fill({ color: 0x050907, alpha: 0.56 });
  shadow.ellipse(SCENE_W / 2, 824, 96, 13).fill({ color: 0x030605, alpha: 0.78 });
  underBull.addChild(shadow);

  // Degradê suave no piso inferior para fundir a cintura do Touro ao palco sem cortes nem triângulos
  const floorGrad = new PIXI.FillGradient({
    type: "linear",
    start: { x: 0, y: 0 },
    end: { x: 0, y: 1 },
    colorStops: [
      { offset: 0, color: "rgba(5, 9, 7, 0)" },
      { offset: 0.48, color: "rgba(5, 9, 7, 0.45)" },
      { offset: 1, color: "rgba(5, 9, 7, 0.96)" },
    ],
  });
  const fade = new PIXI.Graphics();
  fade.rect(0, 770, SCENE_W, 166).fill(floorGrad);
  overBull.addChild(fade);
}

export function drawWinningPaylines(
  g: PixiGraphics,
  winningLines: readonly number[],
  pulse: number,
): void {
  g.clear();
  if (winningLines.length === 0) return;

  for (const lineNum of winningLines) {
    const rows = PAYLINES_343[lineNum - 1];
    if (!rows) continue;
    const pts = rows.map((r, c) => ({
      x: REEL_X[c]! + REEL_W / 2,
      y: REEL_TOP_Y[c]! + r * CELL_H + CELL_H / 2,
    }));

    g.moveTo(pts[0]!.x, pts[0]!.y)
      .lineTo(pts[1]!.x, pts[1]!.y)
      .lineTo(pts[2]!.x, pts[2]!.y)
      .stroke({ width: 7 + pulse * 3, color: 0x22c55e, alpha: 0.35 });

    g.moveTo(pts[0]!.x, pts[0]!.y)
      .lineTo(pts[1]!.x, pts[1]!.y)
      .lineTo(pts[2]!.x, pts[2]!.y)
      .stroke({ width: 3, color: 0xfde047, alpha: 0.95 });

    for (const pt of pts) {
      g.circle(pt.x, pt.y, 38 + pulse * 4).stroke({ width: 2.5, color: 0xfacc15, alpha: 0.85 });
    }
  }
}
