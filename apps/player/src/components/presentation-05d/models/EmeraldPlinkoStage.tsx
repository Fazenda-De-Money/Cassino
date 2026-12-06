"use client";

import { useEffect, useMemo, useRef } from "react";
import { easeOutCubic } from "@/lib/motion/motion-tokens";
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

function interpolateBallPosition(waypoints: readonly Point2D[], progress: number): Point2D {
  if (waypoints.length < 2) {
    return waypoints[0] ?? { x: 180, y: 18 };
  }
  const clamped = Math.min(1, Math.max(0, progress));
  const eased = easeOutCubic(clamped);
  const segCount = waypoints.length - 1;
  const scaled = eased * segCount;
  const idx = Math.min(segCount - 1, Math.floor(scaled));
  const localT = scaled - idx;
  const a = waypoints[idx]!;
  const b = waypoints[idx + 1]!;
  // Pequeno arco de quique entre pinos para leitura mecânica sem exagerar altura
  const bounceArc = idx > 0 && idx < segCount ? Math.sin(localT * Math.PI) * 5.5 : 0;
  return {
    x: a.x + (b.x - a.x) * localT,
    y: a.y + (b.y - a.y) * localT - bounceArc,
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
      const pos = interpolateBallPosition(waypoints, p);
      if (ballGroupRef.current) {
        ballGroupRef.current.setAttribute("transform", `translate(${pos.x.toFixed(2)} ${pos.y.toFixed(2)})`);
      }
    });
  }, [reducedMotion, subscribeProgress, visualState, waypoints]);

  const staticPos = useMemo(() => {
    if (revealed) return waypoints[waypoints.length - 1]!;
    if (isAnimating) return interpolateBallPosition(waypoints, progress);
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
        <div className="flex w-full flex-col items-center justify-center rounded-2xl border border-[#363c52] bg-[#141720] p-4">
          <svg
            data-testid="plinko-visual"
            role="img"
            aria-label={revealed ? accessibleText : `Tabuleiro Plinko de 8 linhas no modo ${mode}`}
            viewBox="0 0 360 264"
            className="h-auto w-full max-w-[400px] select-none"
          >
            <defs>
              <radialGradient id="czPlinkoOrb" cx="35%" cy="30%" r="70%">
                <stop offset="0%" stopColor="#fff3c4" />
                <stop offset="55%" stopColor="#e5b54d" />
                <stop offset="100%" stopColor="#9c6c16" />
              </radialGradient>
            </defs>

            {/* Rastro discreto após início ou revelação */}
            {(revealed || isAnimating) && (
              <polyline
                points={polylinePoints}
                fill="none"
                stroke={won ? "#16b364" : "#e5b54d"}
                strokeWidth="2"
                strokeDasharray="3 4"
                strokeOpacity={revealed ? 0.72 : 0.32}
              />
            )}

            {/* 8 linhas de pinos (36 pinos em triângulo Binomial B(8, 1/2)) */}
            {Array.from({ length: 8 }, (_, row) =>
              Array.from({ length: row + 1 }, (_, col) => {
                const px = 180 + (2 * col - row) * 16;
                const py = 38 + row * 22;
                return (
                  <circle
                    key={`peg-${row}-${col}`}
                    cx={px}
                    cy={py}
                    r="3.6"
                    fill="#94a3b8"
                    stroke="#1e2433"
                    strokeWidth="1"
                  />
                );
              }),
            )}

            {/* 9 cestos na base */}
            {multipliers.map((mult, idx) => {
              const bx = 180 + (2 * idx - 8) * 16;
              const isSelected = revealed && idx === safeBucket;
              const isEdge = idx <= 1 || idx >= 7;
              const fill = isSelected
                ? won
                  ? "#125c39"
                  : "#312412"
                : isEdge
                  ? "#1d2722"
                  : "#191e2b";
              const stroke = isSelected ? (won ? "#22c55e" : "#e5b54d") : "#364059";
              return (
                <g key={`bucket-${idx}`} data-testid={`plinko-bucket-${idx}`}>
                  <rect
                    x={bx - 14}
                    y={224}
                    width={28}
                    height={30}
                    rx={6}
                    fill={fill}
                    stroke={stroke}
                    strokeWidth={isSelected ? "2" : "1"}
                  />
                  <text
                    x={bx}
                    y={239}
                    fill={isSelected ? "#ffffff" : "#cbd5e1"}
                    fontSize="9.2"
                    fontWeight="800"
                    textAnchor="middle"
                    dominantBaseline="central"
                  >
                    {formatPlinkoMultiplier(mult)}
                  </text>
                </g>
              );
            })}

            {/* Esfera autoritativa */}
            <g
              ref={ballGroupRef}
              data-testid="plinko-ball"
              transform={`translate(${staticPos.x.toFixed(2)} ${staticPos.y.toFixed(2)})`}
            >
              <circle cx="0" cy="0" r="7.2" fill="url(#czPlinkoOrb)" stroke="#fff7d6" strokeWidth="1.2" />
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
