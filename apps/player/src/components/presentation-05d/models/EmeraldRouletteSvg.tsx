"use client";

import { memo, useEffect, useRef } from "react";
import type { VisualPresentationState } from "@/lib/presentation/event-book-types";
import { EUROPEAN_ROULETTE_WHEEL_ORDER, getRouletteColor } from "@/lib/renderer/types";

export interface EmeraldRouletteVisualProps {
  pocket: number;
  mode: string;
  won: boolean;
  visualState: VisualPresentationState;
  progress: number;
  subscribeProgress?: (listener: (progress: number) => void) => () => void;
  reducedMotion: boolean;
  accessibleText: string;
}

const STEP_DEG = 360 / EUROPEAN_ROULETTE_WHEEL_ORDER.length;
const CENTER = 160;
const OUTER_R = 136;
const INNER_R = 84;
const LABEL_R = 114;

function polar(cx: number, cy: number, r: number, deg: number) {
  const rad = (deg * Math.PI) / 180;
  return { x: Number((cx + r * Math.cos(rad)).toFixed(2)), y: Number((cy + r * Math.sin(rad)).toFixed(2)) };
}

function wedgePath(cx: number, cy: number, rIn: number, rOut: number, startDeg: number, endDeg: number): string {
  const p0 = polar(cx, cy, rIn, startDeg);
  const p1 = polar(cx, cy, rOut, startDeg);
  const p2 = polar(cx, cy, rOut, endDeg);
  const p3 = polar(cx, cy, rIn, endDeg);
  return `M ${p0.x} ${p0.y} L ${p1.x} ${p1.y} A ${rOut} ${rOut} 0 0 1 ${p2.x} ${p2.y} L ${p3.x} ${p3.y} A ${rIn} ${rIn} 0 0 0 ${p0.x} ${p0.y} Z`;
}

// Pré-computa geometria trigonométrica das 37 casas uma única vez (zero alocação em frames 60Hz)
const PRECOMPUTED_POCKETS = EUROPEAN_ROULETTE_WHEEL_ORDER.map((num, idx) => {
  const color = getRouletteColor(num);
  const startDeg = -90 + (idx - 0.5) * STEP_DEG;
  const endDeg = -90 + (idx + 0.5) * STEP_DEG;
  const midDeg = -90 + idx * STEP_DEG;
  const lp = polar(CENTER, CENTER, LABEL_R, midDeg);
  return {
    num,
    fill: color === "GREEN" ? "#0e7a45" : color === "RED" ? "#b91c1c" : "#181d29",
    pathD: wedgePath(CENTER, CENTER, INNER_R, OUTER_R, startDeg, endDeg),
    highlightD: wedgePath(CENTER, CENTER, INNER_R + 2, OUTER_R - 2, startDeg + 0.6, endDeg - 0.6),
    labelX: lp.x,
    labelY: lp.y,
    labelRotate: Number((midDeg + 90).toFixed(2)),
  };
});

function colorLabelPt(color: "RED" | "BLACK" | "GREEN"): string {
  if (color === "GREEN") return "VERDE (Zero)";
  return color === "RED" ? "VERMELHO" : "PRETO";
}

function easeOutQuart(t: number): number {
  return 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 4);
}

export function computeEmeraldRouletteWheelDeg(
  pocket: number,
  visualState: VisualPresentationState,
  progress: number,
  reducedMotion: boolean,
): number {
  const idx = EUROPEAN_ROULETTE_WHEEL_ORDER.indexOf(
    pocket as (typeof EUROPEAN_ROULETTE_WHEEL_ORDER)[number],
  );
  const safeIdx = idx >= 0 ? idx : 0;
  const finalDeg = 4 * 360 - safeIdx * STEP_DEG;

  if (visualState === "IDLE" || visualState === "PREPARING" || visualState === "CANCELLED" || visualState === "ERROR") {
    return 0;
  }
  if (reducedMotion || visualState === "REVEALING" || visualState === "COMPLETED") {
    return finalDeg;
  }
  return Number((easeOutQuart(progress) * finalDeg).toFixed(2));
}

const StaticRouletteWheelRing = memo(function StaticRouletteWheelRing({
  revealedPocket,
}: {
  revealedPocket: number | null;
}) {
  return (
    <>
      {PRECOMPUTED_POCKETS.map((p) => {
        const isTarget = revealedPocket === p.num;
        return (
          <g key={p.num}>
            <path
              d={p.pathD}
              fill={p.fill}
              stroke={isTarget ? "#e5b54d" : "#a88743"}
              strokeWidth={isTarget ? 2.6 : 0.9}
            />
            {isTarget && <path d={p.highlightD} fill="rgba(229, 181, 77, 0.28)" />}
            <text
              x={p.labelX}
              y={p.labelY}
              fill="#f7f8fa"
              fontSize="9.2"
              fontWeight={isTarget ? "800" : "700"}
              textAnchor="middle"
              dominantBaseline="central"
              transform={`rotate(${p.labelRotate} ${p.labelX} ${p.labelY})`}
            >
              {p.num}
            </text>
          </g>
        );
      })}
    </>
  );
});

export function EmeraldRouletteSvg({
  pocket,
  mode,
  won,
  visualState,
  progress,
  subscribeProgress,
  reducedMotion,
  accessibleText,
}: EmeraldRouletteVisualProps) {
  const wheelSvgRef = useRef<SVGSVGElement | null>(null);
  const ballSvgRef = useRef<SVGSVGElement | null>(null);

  const pocketColor = getRouletteColor(pocket);
  const revealed = visualState === "REVEALING" || visualState === "COMPLETED";
  const initialWheelDeg = computeEmeraldRouletteWheelDeg(pocket, visualState, progress, reducedMotion);
  const isSpin = visualState === "PLAYING" && !reducedMotion;
  const ballEased = isSpin ? easeOutQuart(progress) : 1;
  const ballScale = revealed ? 96 / 132 : isSpin ? (132 - ballEased * 34) / 132 : 96 / 132;
  const ballRotDeg = isSpin ? -(1 - ballEased) * 720 : 0;
  const parityLabel = pocket === 0 ? "ZERO" : pocket % 2 === 0 ? "PAR" : "ÍMPAR";

  useEffect(() => {
    if (!subscribeProgress || visualState !== "PLAYING" || reducedMotion) return;
    return subscribeProgress((p) => {
      const deg = computeEmeraldRouletteWheelDeg(pocket, "PLAYING", p, false);
      if (wheelSvgRef.current) {
        wheelSvgRef.current.style.transform = `rotate(${deg}deg) translateZ(0)`;
      }
      if (ballSvgRef.current) {
        const eased = easeOutQuart(p);
        const scale = (132 - eased * 34) / 132;
        const rot = -(1 - eased) * 720;
        ballSvgRef.current.style.transform = `rotate(${rot.toFixed(2)}deg) scale(${scale.toFixed(4)}) translateZ(0)`;
      }
    });
  }, [pocket, reducedMotion, subscribeProgress, visualState]);

  return (
    <div data-testid="roulette-svg-stage" className="flex flex-col items-center gap-4">
      <div className="relative aspect-square w-full max-w-[300px] select-none">
        {/* Aro externo estático com defletores de latão e pista rebaixada */}
        <svg viewBox="0 0 320 320" aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full">
          <circle cx={CENTER} cy={CENTER} r={153} fill="#1f140d" stroke="#e5b54d" strokeWidth="3" />
          <circle cx={CENTER} cy={CENTER} r={147} fill="#2c1d12" stroke="#a88743" strokeWidth="1.2" />
          <circle cx={CENTER} cy={CENTER} r={141} fill="#12151d" stroke="#363c52" strokeWidth="1.5" />
          <circle cx={CENTER} cy={CENTER} r={136} fill="none" stroke="#524833" strokeWidth="0.9" />
          {[0, 45, 90, 135, 180, 225, 270, 315].map((ang) => {
            const rad = (ang * Math.PI) / 180;
            const dx = CENTER + Math.cos(rad) * 143;
            const dy = CENTER + Math.sin(rad) * 143;
            return (
              <polygon
                key={ang}
                points={`${dx},${dy - 3} ${dx + 4},${dy} ${dx},${dy + 3} ${dx - 4},${dy}`}
                fill="#e5b54d"
                stroke="#2c1d12"
                strokeWidth="0.8"
                transform={`rotate(${ang} ${dx} ${dy})`}
              />
            );
          })}
        </svg>

        {/* Camada rotativa isolada da roda para evitar repaint de 37 textos por frame */}
        <svg
          ref={wheelSvgRef}
          viewBox="0 0 320 320"
          className="relative h-full w-full"
          role="img"
          aria-label={revealed ? accessibleText : `Roda da Roleta Europeia com 37 casas, condição ${mode}`}
          style={{
            transform: `rotate(${initialWheelDeg}deg) translateZ(0)`,
            transformOrigin: "center",
            willChange: isSpin ? "transform" : "auto",
          }}
        >
          <StaticRouletteWheelRing revealedPocket={revealed ? pocket : null} />
        </svg>

        {/* Camada isolada da bolinha em compositor puro */}
        {(visualState === "PLAYING" || revealed) && (
          <svg
            ref={ballSvgRef}
            viewBox="0 0 320 320"
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 h-full w-full"
            style={{
              transform: `rotate(${ballRotDeg.toFixed(2)}deg) scale(${ballScale.toFixed(4)}) translateZ(0)`,
              transformOrigin: "center",
              willChange: isSpin ? "transform" : "auto",
            }}
          >
            <circle cx={CENTER + 1.5} cy={CENTER - 130.2} r={revealed ? 6.8 : 5.8} fill="rgba(0,0,0,0.55)" />
            <circle cx={CENTER} cy={CENTER - 132} r={revealed ? 6.5 : 5.5} fill="#f7f8fa" stroke="#181a22" strokeWidth="1.5" />
            <circle cx={CENTER - 1.6} cy={CENTER - 133.6} r={1.8} fill="#ffffff" />
          </svg>
        )}

        {/* Hub central e textos fixos */}
        <svg viewBox="0 0 320 320" aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full">
          <circle cx={CENTER} cy={CENTER} r={76} fill="#162b22" stroke="#e5b54d" strokeWidth="2.5" />
          <line x1={122} y1={122} x2={198} y2={198} stroke="#d9a441" strokeWidth="2.2" />
          <line x1={198} y1={122} x2={122} y2={198} stroke="#d9a441" strokeWidth="2.2" />
          <circle cx={CENTER} cy={CENTER} r={54} fill="#141720" stroke="#16b364" strokeWidth="2" />
          <circle cx={CENTER} cy={CENTER} r={48} fill="none" stroke="#363c52" strokeWidth="1" />
          <polygon points="160,18 152,4 168,4" fill="#e5b54d" stroke="#181a22" strokeWidth="1.5" />
          <text
            x={CENTER}
            y={CENTER - 6}
            fill="#f7f8fa"
            fontSize={revealed ? "26" : "13"}
            fontWeight="800"
            textAnchor="middle"
            dominantBaseline="central"
          >
            {revealed ? String(pocket) : visualState === "PLAYING" ? "•••" : "0–36"}
          </text>
          <text
            x={CENTER}
            y={CENTER + 17}
            fill="#e5b54d"
            fontSize="9.5"
            fontWeight="700"
            textAnchor="middle"
            dominantBaseline="central"
          >
            {revealed ? colorLabelPt(pocketColor) : `MODO ${mode}`}
          </text>
        </svg>
      </div>

      <div
        data-testid="roulette-accessible-summary"
        className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-center"
      >
        {revealed ? (
          <p className="text-sm font-bold text-[var(--foreground)]">
            Casa confirmada: <span className="text-[var(--accent-gold)]">{pocket}</span> ·{" "}
            {colorLabelPt(pocketColor)} · Paridade {parityLabel} ·{" "}
            {won ? "Condição atendida" : "Condição não atendida"}
          </p>
        ) : (
          <p className="text-xs font-semibold text-[var(--muted-foreground)]">
            Roda europeia de 37 casas pronta · Condição selecionada: {mode}.
          </p>
        )}
      </div>
    </div>
  );
}
