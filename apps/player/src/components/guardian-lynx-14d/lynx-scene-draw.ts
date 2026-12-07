import type { Container as PixiContainer, Graphics as PixiGraphics } from "pixi.js";
import { PAYLINES_3X3 } from "@/lib/guardian-lynx-14d/symbols";

export const SCENE_W = 432;
export const SCENE_H = 936;

export const REEL_X = [56, 169, 282] as const;
export const REEL_W = 94;
export const CELL_H = 136;
export const REEL_ROWS = 3;
export const REEL_TOP_Y = 236; // Grade 3×3 ampliada: y = 236..644

export const LEFT_MEDALLION_LINES = [4, 2, 1, 3, 5] as const;
export const RIGHT_MEDALLION_LINES = [5, 2, 1, 3, 4] as const;

export function buildLynxTempleFrame(
  PIXI: typeof import("pixi.js"),
  parent: PixiContainer,
): { paylineMedallions: { lineNum: number; gfx: PixiGraphics }[]; headerCrestGem: PixiGraphics } {
  const frame = new PIXI.Graphics();

  // Moldura arquitetônica carmim-mogno & bronze para grade simétrica 3×3 ampliada
  frame.roundRect(18, 214, 396, 446, 18).fill({ color: 0x3b0b10, alpha: 0.96 }).stroke({ width: 3.5, color: 0xe3b64b });
  frame.roundRect(24, 220, 384, 434, 14).stroke({ width: 1.5, color: 0x8f1d28 });

  // Pilares laterais carmim com filigrana dourada onde ficam os medalhões 1-5
  frame.roundRect(24, 226, 26, 422, 8).fill(0x5e1219).stroke({ width: 1.5, color: 0xd9a841 });
  frame.roundRect(382, 226, 26, 422, 8).fill(0x5e1219).stroke({ width: 1.5, color: 0xd9a841 });

  // Ornamentos curvos de viga superior do gabinete 3×3
  frame.roundRect(14, 208, 404, 22, 10).fill(0x7c1721).stroke({ width: 2.2, color: 0xf4cf6b });
  frame.moveTo(14, 220).quadraticCurveTo(32, 192, 62, 212).closePath().fill(0xd9a841).stroke({ width: 1.5, color: 0xfef08a });
  frame.moveTo(418, 220).quadraticCurveTo(400, 192, 370, 212).closePath().fill(0xd9a841).stroke({ width: 1.5, color: 0xfef08a });

  // 3 tambores cilíndricos em pergaminho marfim quente
  for (let c = 0; c < 3; c++) {
    const x = REEL_X[c]!;
    const h = REEL_ROWS * CELL_H;
    frame.roundRect(x - 3, REEL_TOP_Y - 3, REEL_W + 6, h + 6, 10).fill(0x2a0f12).stroke({ width: 2.2, color: 0xe2b44b });
    frame.roundRect(x, REEL_TOP_Y, REEL_W, h, 8).fill(0xf7ebd3);
    for (let r = 1; r < REEL_ROWS; r++) {
      frame.rect(x + 6, REEL_TOP_Y + r * CELL_H, REEL_W - 12, 1.5).fill({ color: 0xb9915d, alpha: 0.36 });
    }
  }

  // Divisórias verticais em madeira laqueada e ouro
  for (const divX of [157, 269]) {
    frame.roundRect(divX, REEL_TOP_Y + 2, 7, REEL_ROWS * CELL_H - 4, 3.5).fill(0x8c5a1f).stroke({ width: 1, color: 0xf6d482 });
  }

  // Pergaminho horizontal limpo imediatamente abaixo da grade 3×3 (y = 668..714)
  frame.roundRect(22, 668, 388, 46, 13).fill({ color: 0x5c1118, alpha: 0.96 }).stroke({ width: 2.5, color: 0xe6b94c });
  frame.roundRect(28, 673, 376, 36, 9).stroke({ width: 1.1, color: 0xf6d482, alpha: 0.65 });
  // Volutas laterais do pergaminho
  frame.circle(32, 691, 7).fill(0xd9a841).stroke({ width: 1.5, color: 0xfef08a });
  frame.circle(400, 691, 7).fill(0xd9a841).stroke({ width: 1.5, color: 0xfef08a });

  parent.addChild(frame);

  // 10 medalhões numerados das 5 linhas nos pilares laterais (esq: 4,2,1,3,5 | dir: 5,2,1,3,4)
  const paylineMedallions: { lineNum: number; gfx: PixiGraphics }[] = [];
  const rowOffsets = [274, 356, 440, 524, 606] as const;

  rowOffsets.forEach((gy, idx) => {
    const pairs: readonly [number, number][] = [
      [37, LEFT_MEDALLION_LINES[idx]!],
      [395, RIGHT_MEDALLION_LINES[idx]!],
    ];
    for (const [gx, lineNum] of pairs) {
      const g = new PIXI.Graphics();
      g.circle(0, 0, 10.5).fill(0x3a0c12).stroke({ width: 1.8, color: 0xe8bc52 });
      g.circle(0, 0, 6).fill(0x7c1721);
      g.position.set(gx, gy);
      const label = new PIXI.Text({
        text: String(lineNum),
        style: { fill: 0xfef3c7, fontSize: 10.5, fontWeight: "800", fontFamily: "system-ui, sans-serif" },
      });
      label.anchor.set(0.5);
      g.addChild(label);
      parent.addChild(g);
      paylineMedallions.push({ lineNum, gfx: g });
    }
  });

  const headerCrestGem = new PIXI.Graphics();
  headerCrestGem.poly([0, -10, 8, 0, 0, 10, -8, 0]).fill(0x22c55e).stroke({ width: 1.6, color: 0xfef08a });
  headerCrestGem.position.set(216, 218);
  parent.addChild(headerCrestGem);

  return { paylineMedallions, headerCrestGem };
}

export function buildLynxRoofEave(PIXI: typeof import("pixi.js"), parent: PixiContainer): void {
  const eave = new PIXI.Graphics();
  // Arco de beiral verde-jade superior integrando o Guardião Lince ao templo
  eave
    .moveTo(42, 66)
    .quadraticCurveTo(216, 4, 390, 66)
    .lineTo(398, 86)
    .quadraticCurveTo(216, 26, 34, 86)
    .closePath()
    .fill({ color: 0x0f6b47, alpha: 0.94 })
    .stroke({ width: 2.4, color: 0xe7bc54 });

  // Gomos esculpidos das telhas de jade
  for (let i = 0; i < 11; i++) {
    const tx = 58 + i * 31.6;
    const archOffset = Math.pow((tx - 216) / 180, 2) * 34;
    eave.roundRect(tx - 10, 26 + archOffset, 20, 26, 7).fill({ color: 0x16875a, alpha: 0.9 }).stroke({ width: 1.1, color: 0x6ee7b7, alpha: 0.5 });
  }
  parent.addChild(eave);
}

export function buildLynxReelShade(PIXI: typeof import("pixi.js"), parent: PixiContainer): void {
  const shade = new PIXI.Graphics();
  for (let c = 0; c < 3; c++) {
    const x = REEL_X[c]!;
    const h = REEL_ROWS * CELL_H;
    const steps = 6;
    for (let s = 0; s < steps; s++) {
      const alpha = 0.28 * Math.pow(1 - s / steps, 1.8);
      shade.rect(x, REEL_TOP_Y + s * 6, REEL_W, 6).fill({ color: 0x260c0f, alpha });
      shade.rect(x, REEL_TOP_Y + h - (s + 1) * 6, REEL_W, 6).fill({ color: 0x260c0f, alpha });
    }
    shade.rect(x + 4, REEL_TOP_Y + h * 0.42, REEL_W - 8, 22).fill({ color: 0xffffff, alpha: 0.08 });
  }
  parent.addChild(shade);
}

export function buildSolarAuraRays(PIXI: typeof import("pixi.js")): PixiGraphics {
  const rays = new PIXI.Graphics();
  const spokes = 14;
  for (let i = 0; i < spokes; i++) {
    const a0 = (i * Math.PI * 2) / spokes;
    const a1 = a0 + 0.13;
    const r = 185;
    rays
      .moveTo(0, 0)
      .lineTo(Math.cos(a0) * r, Math.sin(a0) * r)
      .lineTo(Math.cos(a1) * r, Math.sin(a1) * r)
      .closePath()
      .fill({ color: i % 2 === 0 ? 0xfacc15 : 0x34d399, alpha: 0.3 });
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
    // Halo dourado envolvente sobre toda a grade 3×3 (destaque ×10 sem texto agressivo)
    g.roundRect(48, REEL_TOP_Y - 8, 336, REEL_ROWS * CELL_H + 16, 14)
      .stroke({ width: 6 + pulse * 2.5, color: 0xfacc15, alpha: 0.55 });
    g.roundRect(52, REEL_TOP_Y - 4, 328, REEL_ROWS * CELL_H + 8, 11)
      .stroke({ width: 2.5, color: 0xfef08a, alpha: 0.95 });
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
      .stroke({ width: 7 + pulse * 2.5, color: 0xf59e0b, alpha: 0.36 });

    g.moveTo(pts[0]!.x, pts[0]!.y)
      .lineTo(pts[1]!.x, pts[1]!.y)
      .lineTo(pts[2]!.x, pts[2]!.y)
      .stroke({ width: 3, color: 0xfef08a, alpha: 0.95 });

    for (const pt of pts) {
      g.circle(pt.x, pt.y, 40 + pulse * 4).stroke({ width: 2.4, color: 0xfacc15, alpha: 0.85 });
    }
  }
}
