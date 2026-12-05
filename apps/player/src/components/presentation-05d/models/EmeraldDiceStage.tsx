"use client";

import { useEffect, useRef } from "react";
import { easeOutCubic } from "@/lib/motion/motion-tokens";
import type { VisualPresentationState } from "@/lib/presentation/event-book-types";

export interface EmeraldDiceStageProps {
  diceFace: 1 | 2 | 3 | 4 | 5 | 6;
  mode: string;
  won: boolean;
  visualState: VisualPresentationState;
  progress: number;
  subscribeProgress?: (listener: (progress: number) => void) => () => void;
  reducedMotion: boolean;
  useFallback: boolean;
  accessibleText: string;
}

const PIP_COORDS: Record<1 | 2 | 3 | 4 | 5 | 6, ReadonlyArray<readonly [number, number]>> = {
  1: [[50, 50]],
  2: [
    [28, 28],
    [72, 72],
  ],
  3: [
    [28, 28],
    [50, 50],
    [72, 72],
  ],
  4: [
    [28, 28],
    [72, 28],
    [28, 72],
    [72, 72],
  ],
  5: [
    [28, 28],
    [72, 28],
    [50, 50],
    [28, 72],
    [72, 72],
  ],
  6: [
    [28, 24],
    [72, 24],
    [28, 50],
    [72, 50],
    [28, 76],
    [72, 76],
  ],
};

function resolveVisibleFace(
  target: 1 | 2 | 3 | 4 | 5 | 6,
  visualState: VisualPresentationState,
  progress: number,
  reducedMotion: boolean,
): 1 | 2 | 3 | 4 | 5 | 6 {
  if (
    visualState !== "PLAYING" ||
    reducedMotion ||
    progress >= 0.85
  ) {
    return target;
  }
  const step = Math.floor(progress * 10);
  const faces: readonly (1 | 2 | 3 | 4 | 5 | 6)[] = [1, 4, 2, 5, 3, 6];
  return faces[step % faces.length]!;
}

export function EmeraldDiceStage({
  diceFace,
  mode,
  won,
  visualState,
  progress,
  subscribeProgress,
  reducedMotion,
  useFallback,
  accessibleText,
}: EmeraldDiceStageProps) {
  const dieSvgRef = useRef<SVGSVGElement | null>(null);
  const revealed = visualState === "REVEALING" || visualState === "COMPLETED";
  const shownFace = resolveVisibleFace(diceFace, visualState, progress, reducedMotion);
  const tumbleDeg =
    visualState === "PLAYING" && !reducedMotion ? Math.round(easeOutCubic(progress) * 360) : 0;
  const tumbleScale =
    visualState === "PLAYING" && !reducedMotion ? 1 + Math.sin(progress * Math.PI) * 0.08 : 1;

  useEffect(() => {
    if (!subscribeProgress || visualState !== "PLAYING" || reducedMotion) return;
    return subscribeProgress((p) => {
      if (!dieSvgRef.current) return;
      const deg = Math.round(easeOutCubic(p) * 360);
      const tilt = Math.round(Math.sin(p * Math.PI * 2) * 14);
      const scale = (1 + Math.sin(p * Math.PI) * 0.09).toFixed(3);
      dieSvgRef.current.style.transform = `perspective(320px) rotateX(${tilt}deg) rotate(${deg}deg) scale(${scale})`;
    });
  }, [reducedMotion, subscribeProgress, visualState]);

  return (
    <div data-testid="dice-stage" className="flex flex-col items-center gap-4">
      {useFallback ? (
        <div
          data-testid="dice-text-fallback"
          className="w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 text-center"
        >
          <p className="text-xs font-bold uppercase tracking-[0.06em] text-[var(--accent-gold)]">
            Resumo Textual Acessível · Dado D6
          </p>
          <p className="mt-2 font-[var(--font-display)] text-3xl font-extrabold text-[var(--foreground)]">
            {revealed ? `Face ${diceFace}` : "Aguardando lançamento"}
          </p>
          <p className="mt-1 text-sm text-[var(--muted-foreground)]">
            Condição: {mode} · Distribuição uniforme 1/6 por face.
          </p>
        </div>
      ) : (
        <div className="flex min-h-[190px] w-full items-center justify-center rounded-2xl border border-[#363c52] bg-[#141720] p-6">
          <svg
            ref={dieSvgRef}
            viewBox="0 0 120 120"
            className="h-36 w-36 select-none"
            role="img"
            aria-label={revealed ? accessibleText : `Dado D6 pronto para condição ${mode}`}
            style={{
              transform: `perspective(320px) rotate(${tumbleDeg}deg) scale(${tumbleScale})`,
            }}
          >
            <g transform="translate(10, 10)">
              <rect
                x="4"
                y="4"
                width="92"
                height="92"
                rx="18"
                fill="#162b22"
                stroke={revealed ? "#e5b54d" : "#16b364"}
                strokeWidth="3.5"
              />
              <rect
                x="11"
                y="11"
                width="78"
                height="78"
                rx="13"
                fill="#181a22"
                stroke="#363c52"
                strokeWidth="1.2"
              />
              {PIP_COORDS[shownFace].map(([cx, cy], i) => (
                <circle
                  key={`${shownFace}-${i}`}
                  cx={cx}
                  cy={cy}
                  r="7.5"
                  fill={revealed ? "#e5b54d" : "#16b364"}
                  stroke="#07190f"
                  strokeWidth="1"
                />
              ))}
            </g>
          </svg>
        </div>
      )}

      {/* Histograma uniforme das 6 faces */}
      <div className="grid w-full grid-cols-6 gap-1.5" aria-label="Distribuição uniforme das seis faces">
        {([1, 2, 3, 4, 5, 6] as const).map((face) => {
          const active = revealed && face === diceFace;
          return (
            <div
              key={face}
              className={`rounded-lg border px-1.5 py-2 text-center ${
                active
                  ? "border-[var(--accent-gold)] bg-[var(--popover)] text-[var(--accent-gold)] ring-1 ring-[var(--accent-gold)]"
                  : "border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)]"
              }`}
            >
              <span className="block text-xs font-extrabold">{face}</span>
              <span className="block text-[10px] text-[var(--muted-foreground)]">1/6</span>
            </div>
          );
        })}
      </div>

      <div
        data-testid="dice-accessible-summary"
        className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-center"
      >
        {revealed ? (
          <p className="text-sm font-bold text-[var(--foreground)]">
            Face sorteada: <span className="text-[var(--accent-gold)]">{diceFace}</span> · Modo {mode} ·{" "}
            {won ? "Condição atendida" : "Condição não atendida"}
          </p>
        ) : (
          <p className="text-xs font-semibold text-[var(--muted-foreground)]">
            Dado D6 com 6 faces equiprováveis (p = 1/6) · Modo {mode}.
          </p>
        )}
      </div>
    </div>
  );
}
