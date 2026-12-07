import type { Container as PixiContainer, Graphics as PixiGraphics } from "pixi.js";
import type { Fortune343CrownStyle, Fortune343FramePalette } from "@/lib/obsidian-bull/fortune-343-themes";
import { PAYLINES_343 } from "@/lib/obsidian-bull/symbols";

export const SCENE_W = 432;
export const SCENE_H = 936;

export const REEL_X = [58, 169, 280] as const;
export const REEL_W = 94;
export const CELL_H = 98;
export const REEL_ROWS = [3, 4, 3] as const;
export const REEL_TOP_Y = [153, 104, 153] as const;

const DEFAULT_FRAME_PALETTE: Fortune343FramePalette = {
  outerBg: 0x17130f,
  outerBorder: 0xd4a448,
  centerBorder: 0xe3b85d,
  innerTrim: 0x6f5120,
  crownFill: 0xc4933b,
  crownStroke: 0xf7d889,
  reelBg: 0xf3e6c8,
  gemFill: 0x24d184,
  plaqueBg: 0x111716,
  auraPrimary: 0xf2c04c,
  auraSecondary: 0x25d383,
  winAccentHex: "#22c55e",
};

export function buildArchitecturalFrame(
  PIXI: typeof import("pixi.js"),
  parent: PixiContainer,
  palette: Fortune343FramePalette = DEFAULT_FRAME_PALETTE,
  crownStyle: Fortune343CrownStyle = "bull-horns",
): { paylineGems: PixiGraphics[]; headerGem: PixiGraphics; marqueeBulbs: PixiGraphics[] } {
  const frame = new PIXI.Graphics();

  // Moldura de gabinete de cassino 3-4-3 com profundidade chanfrada e filetes metálicos
  frame.roundRect(14, 134, 404, 334, 22).fill({ color: 0x05080f, alpha: 0.72 });
  frame.roundRect(18, 138, 396, 326, 20).fill({ color: palette.outerBg, alpha: 0.96 }).stroke({ width: 4, color: palette.outerBorder });
  frame.roundRect(156, 86, 120, 424, 18).fill({ color: palette.outerBg, alpha: 0.98 }).stroke({ width: 4, color: palette.centerBorder });
  frame.roundRect(24, 144, 384, 314, 15).stroke({ width: 1.5, color: palette.innerTrim });
  frame.roundRect(21, 141, 390, 320, 17).stroke({ width: 1, color: palette.crownStroke, alpha: 0.4 });

  // Frontão imperial metálico chanfrado no topo do gabinete (sem elipses flat cartoon)
  frame.moveTo(150, 96).quadraticCurveTo(216, 44, 282, 96).lineTo(268, 108).quadraticCurveTo(216, 72, 164, 108).closePath();
  frame.fill(palette.crownFill).stroke({ width: 2.2, color: palette.crownStroke });
  frame.moveTo(162, 92).quadraticCurveTo(216, 54, 270, 92).stroke({ width: 1.5, color: 0xffffff, alpha: 0.38 });
  if (crownStyle === "rabbit-ears") {
    // Escultura arquitetônica imperial com duas pontas chanfradas em ouro escovado + cristais
    frame.moveTo(156, 82).lineTo(170, 44).lineTo(194, 72).closePath().fill(palette.outerBorder).stroke({ width: 1.8, color: palette.crownStroke });
    frame.moveTo(276, 82).lineTo(262, 44).lineTo(238, 72).closePath().fill(palette.outerBorder).stroke({ width: 1.8, color: palette.crownStroke });
    frame.poly([173, 54, 180, 66, 173, 74, 166, 66]).fill(palette.gemFill);
    frame.poly([259, 54, 266, 66, 259, 74, 252, 66]).fill(palette.gemFill);
  } else {
    frame.moveTo(146, 86).quadraticCurveTo(132, 60, 154, 48).quadraticCurveTo(148, 70, 168, 84).closePath().fill(palette.outerBorder).stroke({ width: 1.6, color: palette.crownStroke });
    frame.moveTo(286, 86).quadraticCurveTo(300, 60, 278, 48).quadraticCurveTo(284, 70, 264, 84).closePath().fill(palette.outerBorder).stroke({ width: 1.6, color: palette.crownStroke });
  }

  for (let c = 0; c < 3; c++) {
    const x = REEL_X[c]!;
    const y = REEL_TOP_Y[c]!;
    const h = REEL_ROWS[c]! * CELL_H;
    frame.roundRect(x - 3, y - 3, REEL_W + 6, h + 6, 12).fill(0x2a1f10).stroke({ width: 2.2, color: palette.outerBorder });
    frame.roundRect(x, y, REEL_W, h, 9).fill(palette.reelBg);
    for (let r = 1; r < REEL_ROWS[c]!; r++) {
      frame.rect(x + 6, y + r * CELL_H, REEL_W - 12, 1.5).fill({ color: 0xb99a62, alpha: 0.35 });
    }
  }

  for (const divX of [157, 268]) {
    frame.roundRect(divX, 146, 7, 310, 3.5).fill(0x9b6f27).stroke({ width: 1, color: palette.crownStroke });
  }

  // Barra informativa abaixo do cilindro central
  frame.roundRect(30, 514, 372, 40, 12).fill({ color: palette.plaqueBg, alpha: 0.94 }).stroke({ width: 2.2, color: palette.outerBorder });
  frame.roundRect(35, 518, 362, 32, 9).stroke({ width: 1, color: palette.gemFill, alpha: 0.7 });
  frame.circle(44, 534, 5.5).fill(palette.gemFill).stroke({ width: 1.5, color: palette.crownStroke });
  frame.circle(388, 534, 5.5).fill(palette.gemFill).stroke({ width: 1.5, color: palette.crownStroke });

  parent.addChild(frame);

  const paylineGems: PixiGraphics[] = [];
  for (let i = 0; i < 10; i++) {
    const isLeft = i < 5;
    const gx = isLeft ? 39 : 393;
    const gy = 176 + (i % 5) * 62;
    const g = new PIXI.Graphics();
    g.circle(0, 0, 9).fill(palette.outerBg).stroke({ width: 1.6, color: palette.outerBorder });
    g.circle(0, 0, 4.5).fill(palette.innerTrim);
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
  headerGem.poly([0, -13, 10, 0, 0, 13, -10, 0]).fill(palette.gemFill).stroke({ width: 2, color: palette.crownStroke });
  headerGem.position.set(216, 76);
  parent.addChild(headerGem);

  // 24 lâmpadas LED douradas ao redor do gabinete para chase de máquina real de cassino
  const bulbCoords: readonly (readonly [number, number])[] = [
    [164, 90], [184, 82], [248, 82], [268, 90],
    [296, 141], [336, 141], [376, 141], [406, 156],
    [406, 224], [406, 300], [406, 376], [406, 444],
    [376, 461], [336, 461], [296, 461], [256, 507],
    [176, 507], [136, 461], [96, 461], [56, 461],
    [26, 444], [26, 376], [26, 224], [56, 141],
  ];
  const marqueeBulbs: PixiGraphics[] = [];
  for (const [bx, by] of bulbCoords) {
    const bulb = new PIXI.Graphics();
    bulb.circle(0, 0, 4.2).fill({ color: 0xfef08a, alpha: 0.9 });
    bulb.circle(0, 0, 2.0).fill({ color: 0xffffff, alpha: 0.95 });
    bulb.blendMode = "add";
    bulb.position.set(bx, by);
    parent.addChild(bulb);
    marqueeBulbs.push(bulb);
  }

  return { paylineGems, headerGem, marqueeBulbs };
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

export function buildAuraRays(
  PIXI: typeof import("pixi.js"),
  primaryColor = 0xf2c04c,
  secondaryColor = 0x25d383,
): PixiGraphics {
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
      .fill({ color: i % 2 === 0 ? primaryColor : secondaryColor, alpha: 0.24 });
  }
  rays.blendMode = "add";
  return rays;
}

export function buildFloorBlendAndShadow(PIXI: typeof import("pixi.js"), _underBull: PixiContainer, overBull: PixiContainer): void {
  void _underBull;
  // Degradê suave apenas atrás do console inferior para assentar o Touro sem sombra oval flutuante
  const floorGrad = new PIXI.FillGradient({
    type: "linear",
    start: { x: 0, y: 0 },
    end: { x: 0, y: 1 },
    colorStops: [
      { offset: 0, color: "rgba(5, 9, 7, 0)" },
      { offset: 0.45, color: "rgba(5, 9, 7, 0.72)" },
      { offset: 1, color: "rgba(4, 9, 6, 0.99)" },
    ],
  });
  const fade = new PIXI.Graphics();
  fade.rect(0, 782, SCENE_W, 154).fill(floorGrad);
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
