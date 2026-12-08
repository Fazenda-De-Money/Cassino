/**
 * Matemática de apresentação do voo do "Aviador Esmeralda" (curva pública `exp_v1` do Game Engine).
 * O motor é a autoridade: aqui só se desenha o multiplicador a partir do relógio sincronizado.
 * O ponto de queda nunca chega ao navegador antes do fim do voo.
 */
export const AVIADOR_DEFAULT_GROWTH_PER_MS = 0.00012;
export const AVIADOR_MIN_CASHOUT_X100 = 101;

export const AVIADOR_STAKE_STEPS_MINOR = [
  100, 200, 500, 1_000, 2_000, 5_000, 10_000, 20_000, 50_000, 100_000,
] as const;
export const AVIADOR_DEFAULT_STAKE_MINOR = 1_000;

export const AVIADOR_AUTO_TARGETS_X100 = [
  110, 125, 150, 175, 200, 250, 300, 500, 1_000, 2_000, 5_000, 10_000,
] as const;
export const AVIADOR_DEFAULT_AUTO_TARGET_X100 = 200;

/** Multiplicador exibido (centésimos, truncado) após `elapsedMs` de voo; igual a `CrashMultiplierX100At` no Go. */
export function multiplierX100At(elapsedMs: number, growthPerMs = AVIADOR_DEFAULT_GROWTH_PER_MS): number {
  if (!(elapsedMs > 0)) return 100;
  return Math.max(100, Math.floor(100 * Math.exp(growthPerMs * elapsedMs)));
}

/** Primeiro milissegundo de voo em que o multiplicador exibido alcança `x100`. */
export function msToReachX100(x100: number, growthPerMs = AVIADOR_DEFAULT_GROWTH_PER_MS): number {
  if (x100 <= 100) return 0;
  let ms = Math.ceil(Math.log(x100 / 100) / growthPerMs);
  while (ms > 0 && multiplierX100At(ms - 1, growthPerMs) >= x100) ms -= 1;
  while (multiplierX100At(ms, growthPerMs) < x100) ms += 1;
  return ms;
}

/** Valor que o cash-out pagaria agora: aposta × multiplicador (centésimos), sem frações de centavo. */
export function payoutForX100(stakeMinor: number, x100: number): number {
  return Math.floor((stakeMinor * x100) / 100);
}

function groupThousands(value: number): string {
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
}

/** "3,42×", "1.250,00×": aritmética inteira para não herdar erro de ponto flutuante. */
export function formatMultiplierX100(x100: number): string {
  const safe = Math.max(0, Math.trunc(x100));
  return `${groupThousands(Math.floor(safe / 100))},${String(safe % 100).padStart(2, "0")}×`;
}

export function stepStake(current: number, direction: 1 | -1): number {
  const steps = AVIADOR_STAKE_STEPS_MINOR;
  if (direction > 0) return steps.find((s) => s > current) ?? steps[steps.length - 1]!;
  for (let i = steps.length - 1; i >= 0; i -= 1) {
    if (steps[i]! < current) return steps[i]!;
  }
  return steps[0];
}

export function stepAutoTarget(current: number, direction: 1 | -1): number {
  const targets = AVIADOR_AUTO_TARGETS_X100;
  if (direction > 0) return targets.find((t) => t > current) ?? targets[targets.length - 1]!;
  for (let i = targets.length - 1; i >= 0; i -= 1) {
    if (targets[i]! < current) return targets[i]!;
  }
  return targets[0];
}

/* ----------------------------- geometria do gráfico ----------------------------- */

export interface ChartBox {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface ChartScale {
  xMaxMs: number;
  yMaxX100: number;
}

/**
 * A escala acompanha o voo: a ponta da curva estaciona perto de 75% da largura e 77% da altura,
 * deixando espaço para o avião (que é desenhado à frente e acima da ponta) dentro da moldura.
 */
export function chartScaleFor(elapsedMs: number, topX100: number): ChartScale {
  return {
    xMaxMs: Math.max(6_000, elapsedMs * 1.33),
    yMaxX100: Math.max(200, Math.ceil(topX100 * 1.3)),
  };
}

/** Marcas "redondas" do eixo vertical (passos 1, 2, 2,5 ou 5 × 10^k), sempre começando em 1,00×. */
export function yAxisTicksX100(yMaxX100: number, maxTicks = 6): number[] {
  const range = Math.max(1, yMaxX100 - 100);
  const rough = range / Math.max(1, maxTicks - 1);
  const magnitude = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((s) => s >= rough) ?? 10 * magnitude;
  const stepX100 = Math.max(5, Math.round(step / 5) * 5);
  const ticks: number[] = [];
  for (let v = 100; v <= yMaxX100 && ticks.length < 12; v += stepX100) ticks.push(v);
  return ticks;
}

export function chartPoint(box: ChartBox, scale: ChartScale, ms: number, x100: number): { x: number; y: number } {
  const w = box.right - box.left;
  const h = box.bottom - box.top;
  const x = box.left + (Math.min(ms, scale.xMaxMs) / scale.xMaxMs) * w;
  const y = box.bottom - (Math.max(0, x100 - 100) / Math.max(1, scale.yMaxX100 - 100)) * h;
  return { x, y: Math.max(box.top, y) };
}

export interface CurveGeometry {
  linePath: string;
  areaPath: string;
  tip: { x: number; y: number };
  angleDeg: number;
  dots: Array<{ x: number; y: number }>;
}

/** Curva contínua (sem truncar) do início até `endMs`, com a inclinação da ponta para orientar o avião. */
export function buildCurveGeometry(
  box: ChartBox,
  scale: ChartScale,
  endMs: number,
  growthPerMs = AVIADOR_DEFAULT_GROWTH_PER_MS,
  samples = 48,
): CurveGeometry {
  const end = Math.max(0, endMs);
  const pts: Array<{ x: number; y: number }> = [];
  for (let i = 0; i <= samples; i += 1) {
    const t = (end * i) / samples;
    pts.push(chartPoint(box, scale, t, 100 * Math.exp(growthPerMs * t)));
  }
  const fmt = (n: number) => n.toFixed(1);
  const linePath = pts.map((p, i) => `${i === 0 ? "M" : "L"}${fmt(p.x)} ${fmt(p.y)}`).join(" ");
  const tip = pts[pts.length - 1]!;
  const areaPath = `${linePath} L${fmt(tip.x)} ${fmt(box.bottom)} L${fmt(box.left)} ${fmt(box.bottom)} Z`;

  const w = box.right - box.left;
  const h = box.bottom - box.top;
  const slopeX100PerMs = growthPerMs * 100 * Math.exp(growthPerMs * end);
  const dyDx = (slopeX100PerMs * h) / Math.max(1, scale.yMaxX100 - 100) / (w / scale.xMaxMs);
  const angleDeg = Math.max(-48, Math.min(-6, (-Math.atan(dyDx) * 180) / Math.PI));

  const dots: Array<{ x: number; y: number }> = [];
  for (let i = 1; i <= 5; i += 1) {
    const p = pts[Math.round((samples * i) / 6)];
    if (p && end > 400) dots.push(p);
  }
  return { linePath, areaPath, tip, angleDeg, dots };
}
