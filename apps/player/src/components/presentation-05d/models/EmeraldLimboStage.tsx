"use client";

import { useEffect, useMemo, useRef } from "react";
import { easeOutCubic } from "@/lib/motion/motion-tokens";
import type { VisualPresentationState } from "@/lib/presentation/event-book-types";

export interface EmeraldLimboStageProps {
  roll: number;
  resultX100: number;
  targetX100: number;
  mode: string;
  won: boolean;
  visualState: VisualPresentationState;
  progress: number;
  subscribeProgress?: (listener: (progress: number) => void) => () => void;
  reducedMotion: boolean;
  useFallback: boolean;
  accessibleText: string;
}

const ARC_CIRCUMFERENCE = 251.33; // pi * r (r = 80)

export function formatLimboX100(x100: number): string {
  const safe = Math.max(100, Math.round(x100));
  const whole = Math.floor(safe / 100);
  const frac = String(safe % 100).padStart(2, "0");
  return `${whole.toLocaleString("pt-BR")},${frac}×`;
}

function logRatioForX100(x100: number): number {
  const clamped = Math.max(100, Math.min(960000, x100));
  return Math.min(1, Math.max(0, Math.log10(clamped / 100) / Math.log10(9600)));
}

export function EmeraldLimboStage({
  roll,
  resultX100,
  targetX100,
  mode,
  won,
  visualState,
  progress,
  subscribeProgress,
  reducedMotion,
  useFallback,
  accessibleText,
}: EmeraldLimboStageProps) {
  const counterTextRef = useRef<HTMLParagraphElement | null>(null);
  const arcPathRef = useRef<SVGPathElement | null>(null);
  const revealed = visualState === "REVEALING" || visualState === "COMPLETED";
  const isClimbing = visualState === "PLAYING" && !reducedMotion;

  const targetRatio = useMemo(() => logRatioForX100(targetX100), [targetX100]);
  const targetMarkerPoint = useMemo(() => {
    const theta = Math.PI * (1 - targetRatio);
    return {
      x: 160 + 80 * Math.cos(theta),
      y: 124 - 80 * Math.sin(theta),
    };
  }, [targetRatio]);

  useEffect(() => {
    if (!subscribeProgress || visualState !== "PLAYING" || reducedMotion) return;
    return subscribeProgress((p) => {
      const clamped = Math.min(1, Math.max(0, p));
      const eased = easeOutCubic(clamped);
      const currentX100 = Math.round(100 + (resultX100 - 100) * eased);
      const ratio = logRatioForX100(currentX100);
      if (counterTextRef.current) {
        counterTextRef.current.textContent = formatLimboX100(currentX100);
      }
      if (arcPathRef.current) {
        arcPathRef.current.style.strokeDashoffset = (ARC_CIRCUMFERENCE * (1 - ratio)).toFixed(2);
      }
    });
  }, [reducedMotion, resultX100, subscribeProgress, visualState]);

  const staticX100 = revealed
    ? resultX100
    : isClimbing
      ? Math.round(100 + (resultX100 - 100) * easeOutCubic(Math.min(1, Math.max(0, progress))))
      : 100;
  const staticRatio = revealed ? logRatioForX100(resultX100) : isClimbing ? logRatioForX100(staticX100) : 0;
  const strokeColor = revealed ? (won ? "#22c55e" : "#e5b54d") : "#16b364";

  return (
    <div data-testid="limbo-stage" className="flex flex-col items-center gap-4">
      {useFallback ? (
        <div
          data-testid="limbo-text-fallback"
          className="w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 text-center"
        >
          <p className="text-xs font-bold uppercase tracking-[0.06em] text-[var(--accent-gold)]">
            Resumo Textual Acessível · Multiplicador Alvo
          </p>
          <p className="mt-2 font-[var(--font-display)] text-3xl font-extrabold tabular-nums text-[var(--foreground)]">
            {revealed ? formatLimboX100(resultX100) : "1,00× (aguardando)"}
          </p>
          <p className="mt-1 text-sm text-[var(--muted-foreground)]">
            Alvo selecionado: {formatLimboX100(targetX100)} ({mode}) · Sorteio #{roll}
          </p>
        </div>
      ) : (
        <div className="flex w-full flex-col items-center justify-center rounded-2xl border border-[#363c52] bg-[#141720] px-4 py-5">
          <svg
            data-testid="limbo-visual"
            role="img"
            aria-label={
              revealed
                ? accessibleText
                : `Medidor Multiplicador Alvo configurado para ${formatLimboX100(targetX100)}`
            }
            viewBox="0 0 320 156"
            className="h-auto w-full max-w-[340px] select-none"
          >
            {/* Arco base */}
            <path
              d="M 80 124 A 80 80 0 0 1 240 124"
              fill="none"
              stroke="#262c3d"
              strokeWidth="12"
              strokeLinecap="round"
            />
            {/* Arco de progresso */}
            <path
              ref={arcPathRef}
              d="M 80 124 A 80 80 0 0 1 240 124"
              fill="none"
              stroke={strokeColor}
              strokeWidth="12"
              strokeLinecap="round"
              strokeDasharray={ARC_CIRCUMFERENCE}
              strokeDashoffset={(ARC_CIRCUMFERENCE * (1 - staticRatio)).toFixed(2)}
            />
            {/* Marcador do alvo na escala log */}
            <circle
              cx={targetMarkerPoint.x.toFixed(1)}
              cy={targetMarkerPoint.y.toFixed(1)}
              r="5"
              fill="#e5b54d"
              stroke="#141720"
              strokeWidth="2"
            />
            <text
              x="80"
              y="146"
              fill="#94a3b8"
              fontSize="10"
              fontWeight="700"
              textAnchor="middle"
            >
              1,00×
            </text>
            <text
              x="160"
              y="146"
              fill="#e5b54d"
              fontSize="10.5"
              fontWeight="800"
              textAnchor="middle"
            >
              Alvo {formatLimboX100(targetX100)}
            </text>
            <text
              x="240"
              y="146"
              fill="#94a3b8"
              fontSize="10"
              fontWeight="700"
              textAnchor="middle"
            >
              9.600×
            </text>
          </svg>

          <p
            ref={counterTextRef}
            data-testid="limbo-counter-value"
            className={`-mt-14 mb-4 font-[var(--font-display)] text-4xl font-extrabold tracking-tight tabular-nums ${
              revealed ? (won ? "text-[#34d399]" : "text-[var(--accent-gold)]") : "text-[#f8fafc]"
            }`}
          >
            {formatLimboX100(staticX100)}
          </p>

          <span
            className={`rounded-full border px-3 py-1 text-xs font-extrabold uppercase tracking-[0.06em] ${
              revealed
                ? won
                  ? "border-[#22c55e]/50 bg-[#123c28] text-[#86efac]"
                  : "border-[#e5b54d]/40 bg-[#2a2214] text-[#fde68a]"
                : "border-[#363c52] bg-[#1a1e2a] text-[#cbd5e1]"
            }`}
          >
            {revealed ? (won ? "Alvo Atingido" : "Abaixo do Alvo") : `Modo ${mode}`}
          </span>
        </div>
      )}

      <div
        data-testid="limbo-accessible-summary"
        className="flex min-h-[56px] w-full items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-center"
      >
        {revealed ? (
          <p className="text-sm font-bold text-[var(--foreground)]">
            Multiplicador observado:{" "}
            <span className="tabular-nums text-[var(--accent-gold)]">{formatLimboX100(resultX100)}</span> · Alvo{" "}
            <span className="tabular-nums">{formatLimboX100(targetX100)}</span> · Sorteio #{roll} ·{" "}
            {won ? "Condição atendida" : "Condição não atendida"}
          </p>
        ) : (
          <p className="text-xs font-semibold text-[var(--muted-foreground)]">
            Espaço uniforme 0..9999 em Pareto discreta · Alvo {formatLimboX100(targetX100)}.
          </p>
        )}
      </div>
    </div>
  );
}
