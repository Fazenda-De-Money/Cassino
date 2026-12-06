"use client";

import { useEffect, useMemo, useRef } from "react";
import type { PlinkoStep, VisualPresentationState } from "@/lib/presentation/event-book-types";

export interface EmeraldPlinkoStageProps {
  path: readonly PlinkoStep[];
  bucket: number;
  mode: string;
  won: boolean;
  visualState: VisualPresentationState;
  progress: number;
  subscribeProgress?: (listener: (progress: number) => void) => () => void;
  reducedMotion: boolean;
  useFallback: boolean;
  accessibleText: string;
}

const PLINKO_MULTIPLIERS: Record<string, readonly number[]> = {
  LOW: [550, 210, 110, 100, 42, 100, 110, 210, 550],
  MEDIUM: [1300, 300, 140, 85, 0, 85, 140, 300, 1300],
  HIGH: [2900, 450, 150, 30, 0, 30, 150, 450, 2900],
};

interface Point2D {
  x: number;
  y: number;
}

function buildWaypoints(path: readonly PlinkoStep[]): Point2D[] {
  const points: Point2D[] = [{ x: 180, y: 18 }];
  let rightCount = 0;
  for (let row = 0; row < 8; row += 1) {
    const step = path[row] ?? "L";
    const xBefore = 180 + (2 * rightCount - row) * 16;
    const pegY = 38 + row * 22;
    points.push({ x: xBefore, y: pegY - 5 });
    if (step === "R") {
      rightCount += 1;
    }
  }
  const finalBucketX = 180 + (2 * rightCount - 8) * 16;
  points.push({ x: finalBucketX, y: 222 });
  return points;
}

function interpolateBallPosition(waypoints: readonly Point2D[], progress: number): {
  pos: Point2D;
  hitPegIndex: number;
} {
  if (waypoints.length < 2) {
    return { pos: waypoints[0] ?? { x: 180, y: 18 }, hitPegIndex: -1 };
  }
  const clamped = Math.min(1, Math.max(0, progress));
  // Easing quase linear na descida com desaceleração natural no pouso final
  const eased = clamped < 0.85 ? clamped / 0.88 : 0.9659 + (1 - Math.pow(1 - (clamped - 0.85) / 0.15, 2)) * 0.0341;
  const segCount = waypoints.length - 1;
  const scaled = Math.min(segCount - 0.0001, eased * segCount);
  const idx = Math.max(0, Math.floor(scaled));
  const localT = scaled - idx;
  const a = waypoints[idx]!;
  const b = waypoints[idx + 1]!;
  // Parábola gravitacional entre pinos + micro quique ao bater
  const bounceArc = idx > 0 && idx < segCount ? Math.sin(localT * Math.PI) * 6.5 : 0;
  const easeHoriz = localT < 0.5 ? 2 * localT * localT : 1 - Math.pow(-2 * localT + 2, 2) / 2;
  const fallGravity = Math.pow(localT, 1.35);
  return {
    pos: {
      x: a.x + (b.x - a.x) * easeHoriz,
      y: a.y + (b.y - a.y) * fallGravity - bounceArc,
    },
    hitPegIndex: idx >= 1 && idx <= 8 ? idx - 1 : -1,
  };
}

function formatPlinkoMultiplier(x100: number): string {
  if (x100 === 0) return "0×";
  if (x100 % 100 === 0) return `${(x100 / 100).toFixed(0)}×`;
  return `${(x100 / 100).toFixed(2).replace(".", ",")}×`;
}

export function EmeraldPlinkoStage({
  path,
  bucket,
  mode,
  won,
  visualState,
  progress,
  subscribeProgress,
  reducedMotion,
  useFallback,
  accessibleText,
}: EmeraldPlinkoStageProps) {
  const ballGroupRef = useRef<SVGGElement | null>(null);
  const pegFlashRef = useRef<SVGCircleElement | null>(null);
  const revealed = visualState === "REVEALING" || visualState === "COMPLETED";
  const isAnimating = visualState === "PLAYING" && !reducedMotion;

  const multipliers = PLINKO_MULTIPLIERS[mode] ?? PLINKO_MULTIPLIERS.MEDIUM;
  const safeBucket = Math.max(0, Math.min(8, bucket));
  const waypoints = useMemo(() => buildWaypoints(path), [path]);
  const polylinePoints = useMemo(
    () => waypoints.map((pt) => `${pt.x.toFixed(1)},${pt.y.toFixed(1)}`).join(" "),
    [waypoints],
  );

  useEffect(() => {
    if (!subscribeProgress || visualState !== "PLAYING" || reducedMotion) return;
    return subscribeProgress((p) => {
      const { pos, hitPegIndex } = interpolateBallPosition(waypoints, p);
      if (ballGroupRef.current) {
        ballGroupRef.current.setAttribute("transform", `translate(${pos.x.toFixed(2)} ${pos.y.toFixed(2)})`);
      }
      if (pegFlashRef.current) {
        if (hitPegIndex >= 0 && p < 0.94) {
          const pegPt = waypoints[hitPegIndex + 1]!;
          pegFlashRef.current.setAttribute("cx", pegPt.x.toFixed(1));
          pegFlashRef.current.setAttribute("cy", (pegPt.y + 5).toFixed(1));
          pegFlashRef.current.style.opacity = "0.9";
        } else {
          pegFlashRef.current.style.opacity = "0";
        }
      }
    });
  }, [reducedMotion, subscribeProgress, visualState, waypoints]);

  const staticPos = useMemo(() => {
    if (revealed) return waypoints[waypoints.length - 1]!;
    if (isAnimating) return interpolateBallPosition(waypoints, progress).pos;
    return waypoints[0]!;
  }, [isAnimating, progress, revealed, waypoints]);

  const bucketMultiplier = multipliers[safeBucket] ?? 0;

  return (
    <div data-testid="plinko-stage" className="flex flex-col items-center gap-4">
      {useFallback ? (
        <div
          data-testid="plinko-text-fallback"
          className="w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 text-center"
        >
          <p className="text-xs font-bold uppercase tracking-[0.06em] text-[var(--accent-gold)]">
            Resumo Textual Acessível · Pirâmide Plinko
          </p>
          <p className="mt-2 font-[var(--font-display)] text-3xl font-extrabold tabular-nums text-[var(--foreground)]">
            {revealed ? `Cesto ${safeBucket} (${formatPlinkoMultiplier(bucketMultiplier)})` : "Aguardando queda"}
          </p>
          <p className="mt-1 text-sm text-[var(--muted-foreground)]">
            Risco {mode} · Caminho de 8 desvios: {revealed ? path.join(" → ") : "pronto no topo"}
          </p>
        </div>
      ) : (
        <div className="flex w-full flex-col items-center justify-center rounded-2xl border border-[#3a435a] bg-[radial-gradient(circle_at_50%_18%,#1b2c26_0%,#121620_64%,#0d1018_100%)] p-4 shadow-inner">
          <svg
            data-testid="plinko-visual"
            role="img"
            aria-label={revealed ? accessibleText : `Tabuleiro Plinko de 8 linhas no modo ${mode}`}
            viewBox="0 0 360 268"
            className="h-auto w-full max-w-[420px] select-none"
          >
            <defs>
              <radialGradient id="czPlinkoOrb" cx="35%" cy="28%" r="70%">
                <stop offset="0%" stopColor="#fff8d6" />
                <stop offset="48%" stopColor="#f5c451" />
                <stop offset="100%" stopColor="#a16207" />
              </radialGradient>
              <radialGradient id="czPlinkoOrbGlow" cx="50%" cy="50%" r="50%">
                <stop offset="0%" stopColor="#facc15" stopOpacity="0.65" />
                <stop offset="100%" stopColor="#facc15" stopOpacity="0" />
              </radialGradient>
              <radialGradient id="czPlinkoPeg" cx="35%" cy="30%" r="70%">
                <stop offset="0%" stopColor="#f8fafc" />
                <stop offset="55%" stopColor="#cbd5e1" />
                <stop offset="100%" stopColor="#64748b" />
              </radialGradient>
            </defs>

            {/* Rastro discreto após início ou revelação */}
            {(revealed || isAnimating) && (
              <polyline
                points={polylinePoints}
                fill="none"
                stroke={won ? "#22c55e" : "#f5c451"}
                strokeWidth="2.4"
                strokeDasharray="3 4"
                strokeOpacity={revealed ? 0.8 : 0.38}
              />
            )}

            {/* 8 linhas de pinos metálicos (36 pinos em triângulo Binomial B(8, 1/2)) */}
            {Array.from({ length: 8 }, (_, row) =>
              Array.from({ length: row + 1 }, (_, col) => {
                const px = 180 + (2 * col - row) * 16;
                const py = 38 + row * 22;
                return (
                  <circle
                    key={`peg-${row}-${col}`}
                    cx={px}
                    cy={py}
                    r="4"
                    fill="url(#czPlinkoPeg)"
                    stroke="#0f172a"
                    strokeWidth="1"
                  />
                );
              }),
            )}

            {/* 9 cestos com mapa de calor por multiplicador */}
            {multipliers.map((mult, idx) => {
              const bx = 180 + (2 * idx - 8) * 16;
              const isSelected = revealed && idx === safeBucket;
              const distFromCenter = Math.abs(idx - 4);
              const baseFill =
                distFromCenter === 4
                  ? "#581c1c"
                  : distFromCenter === 3
                    ? "#6b3710"
                    : distFromCenter === 2
                      ? "#4d3812"
                      : distFromCenter === 1
                        ? "#163b2b"
                        : "#1b2232";
              const baseStroke =
                distFromCenter === 4
                  ? "#ef4444"
                  : distFromCenter === 3
                    ? "#f59e0b"
                    : distFromCenter === 2
                      ? "#d9a441"
                      : "#3b4764";
              const fill = isSelected ? (won ? "#16a34a" : "#78350f") : baseFill;
              const stroke = isSelected ? (won ? "#86efac" : "#fde68a") : baseStroke;
              return (
                <g key={`bucket-${idx}`} data-testid={`plinko-bucket-${idx}`}>
                  <rect
                    x={bx - 14.5}
                    y={224}
                    width={29}
                    height={32}
                    rx={7}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={isSelected ? "2.4" : "1.2"}
                  />
                  <text
                    x={bx}
                    y={240}
                    fill={isSelected ? "#ffffff" : "#f8fafc"}
                    fontSize="9.4"
                    fontWeight="900"
                    textAnchor="middle"
                    dominantBaseline="central"
                  >
                    {formatPlinkoMultiplier(mult)}
                  </text>
                </g>
              );
            })}

            {/* Anel de impacto ao vivo nos pinos */}
            <circle
              ref={pegFlashRef}
              cx="180"
              cy="38"
              r="8"
              fill="none"
              stroke="#fde047"
              strokeWidth="2"
              style={{ opacity: 0, transition: "opacity 90ms ease-out" }}
            />

            {/* Esfera autoritativa */}
            <g
              ref={ballGroupRef}
              data-testid="plinko-ball"
              transform={`translate(${staticPos.x.toFixed(2)} ${staticPos.y.toFixed(2)})`}
            >
              <circle cx="0" cy="0" r="14" fill="url(#czPlinkoOrbGlow)" />
              <circle cx="0" cy="0" r="7.8" fill="url(#czPlinkoOrb)" stroke="#fffbe6" strokeWidth="1.4" />
            </g>
          </svg>
        </div>
      )}

      <div
        data-testid="plinko-accessible-summary"
        className="flex min-h-[56px] w-full items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-center"
      >
        {revealed ? (
          <p className="text-sm font-bold text-[var(--foreground)]">
            Cesto <span className="tabular-nums text-[var(--accent-gold)]">{safeBucket}</span> ·{" "}
            <span className="tabular-nums">{formatPlinkoMultiplier(bucketMultiplier)}</span> · Rota{" "}
            <span className="font-mono text-xs">{path.join("")}</span> ·{" "}
            {won ? "Retorno positivo" : "Cesto sem ganho"}
          </p>
        ) : (
          <p className="text-xs font-semibold text-[var(--muted-foreground)]">
            Pirâmide binomial B(8, 1/2) · 9 cestos · Perfil {mode}.
          </p>
        )}
      </div>
    </div>
  );
}
