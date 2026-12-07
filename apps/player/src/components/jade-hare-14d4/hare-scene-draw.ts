import type { Container as PixiContainer, Graphics as PixiGraphics } from "pixi.js";
import { PAYLINES_HARE_343 } from "@/lib/jade-hare-14d4/symbols";

export const SCENE_W = 432;
export const SCENE_H = 936;

// Geometria exata 3-4-3 (colunas 1 e 3 com 3 posições, coluna 2 central com 4 posições)
export const REEL_X = [56, 169, 282] as const;
export const REEL_W = 94;
export const CELL_H = 104;
export const REEL_ROWS = [3, 4, 3] as const;
export const REEL_TOP_Y = [278, 226, 278] as const;

const LEFT_PILLAR_NUMS = [2, 3, 1, 6, 7, 4, 5, 10, 8, 9] as const;
const RIGHT_PILLAR_NUMS = [2, 4, 1, 6, 8, 3, 5, 10, 7, 9] as const;

export function buildHare343Frame(
  PIXI: typeof import("pixi.js"),
  parent: PixiContainer,
): { paylineMedallions: { lineNum: number; gfx: PixiGraphics }[]; shimmerMask: PixiGraphics } {
  const frame = new PIXI.Graphics();

  // Moldura escalonada 3-4-3 em azul-índigo real + ouro urbano
  frame.roundRect(18, 260, 396, 354, 18).fill({ color: 0x16194a, alpha: 0.96 }).stroke({ width: 3.5, color: 0xf4cb58 });
  frame.roundRect(156, 206, 120, 450, 16).fill({ color: 0x16194a, alpha: 0.98 }).stroke({ width: 3.5, color: 0xfde047 });

  // Pilares laterais néon violeta-carmim
  frame.roundRect(22, 268, 28, 338, 8).fill(0x581c87).stroke({ width: 1.5, color: 0xe879f9 });
  frame.roundRect(382, 268, 28, 338, 8).fill(0x581c87).stroke({ width: 1.5, color: 0xe879f9 });

  // 3 tambores cilíndricos em azul real profundo
  for (let c = 0; c < 3; c++) {
    const x = REEL_X[c]!;
    const y = REEL_TOP_Y[c]!;
    const h = REEL_ROWS[c]! * CELL_H;
    frame.roundRect(x - 3, y - 3, REEL_W + 6, h + 6, 10).fill(0x0f1238).stroke({ width: 2.2, color: 0xf4cb58 });
    frame.roundRect(x, y, REEL_W, h, 8).fill(0x1b2b7a);
    for (let r = 1; r < REEL_ROWS[c]!; r++) {
      frame.rect(x + 6, y + r * CELL_H, REEL_W - 12, 1.5).fill({ color: 0x6366f1, alpha: 0.38 });
    }
  }

  // Divisórias verticais douradas
  for (const divX of [157, 269]) {
    frame.roundRect(divX, 268, 7, 334, 3.5).fill(0xb45309).stroke({ width: 1, color: 0xfef08a });
  }

  // Faixa de status imediatamente abaixo da grade 3-4-3 flanqueada por emblemas de lebre
  frame.roundRect(22, 662, 388, 44, 12).fill({ color: 0x2e1065, alpha: 0.96 }).stroke({ width: 2.4, color: 0xf4cb58 });
  for (const fx of [38, 394]) {
    frame.circle(fx, 684, 12).fill(0xfde047).stroke({ width: 1.5, color: 0x854d0e });
    frame.ellipse(fx - 4, 669, 3, 7).fill(0xfde047);
    frame.ellipse(fx + 4, 669, 3, 7).fill(0xfde047);
  }

  parent.addChild(frame);

  // Reflexo metálico animado que desliza pela moldura 3-4-3
  const shimmerMask = new PIXI.Graphics();
  shimmerMask.rect(18, 206, 396, 450).fill(0xffffff);
  parent.addChild(shimmerMask);

  // 20 medalhões néon das 10 linhas nas bordas laterais
  const paylineMedallions: { lineNum: number; gfx: PixiGraphics }[] = [];
  for (let i = 0; i < 10; i++) {
    const gy = 285 + i * 31;
    const specs: readonly [number, number][] = [
      [36, LEFT_PILLAR_NUMS[i]!],
      [396, RIGHT_PILLAR_NUMS[i]!],
    ];
    for (const [gx, lineNum] of specs) {
      const g = new PIXI.Graphics();
      g.circle(0, 0, 8.2).fill(0x3b0764).stroke({ width: 1.2, color: 0xf0abfc });
      g.position.set(gx, gy);
      const t = new PIXI.Text({
        text: String(lineNum),
        style: { fill: 0xfef9c3, fontSize: 8.5, fontWeight: "800", fontFamily: "system-ui, sans-serif" },
      });
      t.anchor.set(0.5);
      g.addChild(t);
      parent.addChild(g);
      paylineMedallions.push({ lineNum, gfx: g });
    }
  }

  return { paylineMedallions, shimmerMask };
}

export function buildHareReelShade(PIXI: typeof import("pixi.js"), parent: PixiContainer): void {
  const shade = new PIXI.Graphics();
  for (let c = 0; c < 3; c++) {
    const x = REEL_X[c]!;
    const y = REEL_TOP_Y[c]!;
    const h = REEL_ROWS[c]! * CELL_H;
    for (let s = 0; s < 6; s++) {
      const alpha = 0.34 * Math.pow(1 - s / 6, 1.8);
      shade.rect(x, y + s * 6, REEL_W, 6).fill({ color: 0x090a29, alpha });
      shade.rect(x, y + h - (s + 1) * 6, REEL_W, 6).fill({ color: 0x090a29, alpha });
    }
    shade.rect(x + 4, y + h * 0.42, REEL_W - 8, 18).fill({ color: 0xffffff, alpha: 0.08 });
  }
  parent.addChild(shade);
}

export function buildHareVolumetricRays(PIXI: typeof import("pixi.js")): PixiGraphics {
  const rays = new PIXI.Graphics();
  const spokes = 14;
  for (let i = 0; i < spokes; i++) {
    const a0 = (i * Math.PI * 2) / spokes;
    const a1 = a0 + 0.14;
    rays
      .moveTo(0, 0)
      .lineTo(Math.cos(a0) * 210, Math.sin(a0) * 210)
      .lineTo(Math.cos(a1) * 210, Math.sin(a1) * 210)
      .closePath()
      .fill({ color: i % 2 === 0 ? 0xfacc15 : 0x34d399, alpha: 0.28 });
  }
  rays.blendMode = "add";
  return rays;
}

export function drawHareWinningLinesAndContours(
  g: PixiGraphics,
  winningLines: readonly number[],
  highlightedKeys: ReadonlySet<string>,
  contourAlpha: number,
  pulse: number,
): void {
  g.clear();

  // Contornos dourados brilhantes nas células ativas / sequência cinematográfica 14D.5.1
  if (contourAlpha > 0.05) {
    for (let c = 0; c < 3; c++) {
      const rows = REEL_ROWS[c]!;
      for (let r = 0; r < rows; r++) {
        const key = `${c}:${r}`;
        if (!highlightedKeys.has(key) && contourAlpha < 0.45) continue;
        const cx = REEL_X[c]! + 6;
        const cy = REEL_TOP_Y[c]! + r * CELL_H + 6;
        g.roundRect(cx, cy, REEL_W - 12, CELL_H - 12, 10).stroke({
          width: 2.6 + pulse * 1.1,
          color: 0xfde047,
          alpha: Math.min(1, contourAlpha),
        });
      }
    }
  }

  for (const lineNum of winningLines) {
    const rows = PAYLINES_HARE_343[lineNum - 1];
    if (!rows) continue;
    const pts = rows.map((r, c) => ({
      x: REEL_X[c]! + REEL_W / 2,
      y: REEL_TOP_Y[c]! + r * CELL_H + CELL_H / 2,
    }));
    g.moveTo(pts[0]!.x, pts[0]!.y)
      .lineTo(pts[1]!.x, pts[1]!.y)
      .lineTo(pts[2]!.x, pts[2]!.y)
      .stroke({ width: 6 + pulse * 2.5, color: 0xe879f9, alpha: 0.34 });
    g.moveTo(pts[0]!.x, pts[0]!.y)
      .lineTo(pts[1]!.x, pts[1]!.y)
      .lineTo(pts[2]!.x, pts[2]!.y)
      .stroke({ width: 2.8, color: 0xfef08a, alpha: 0.96 });
  }
}
