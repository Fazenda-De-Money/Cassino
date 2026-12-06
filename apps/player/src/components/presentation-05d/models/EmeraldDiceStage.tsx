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
  const dieShadowRef = useRef<HTMLDivElement | null>(null);
  const faceGroupRefs = useRef<Array<SVGGElement | null>>([]);
  const revealed = visualState === "REVEALING" || visualState === "COMPLETED";
  const shownFace = resolveVisibleFace(diceFace, visualState, progress, reducedMotion);
  const isPlaying = visualState === "PLAYING" && !reducedMotion;
  const tumbleDeg = isPlaying ? Math.round(easeOutCubic(progress) * 720) : 0;
  const arc = isPlaying ? Math.abs(Math.sin(Math.min(1, Math.max(0, progress)) * Math.PI * 3)) * (1 - progress * 0.7) : 0;
  const tumbleScale = 1 + arc * 0.1;

  useEffect(() => {
    if (!subscribeProgress || visualState !== "PLAYING" || reducedMotion) return;
    return subscribeProgress((p) => {
      const clamped = Math.min(1, Math.max(0, p));
      // 3 quiques parabólicos decrescentes com rotação contínua até travar
      const bounce = Math.abs(Math.sin(clamped * Math.PI * 3)) * (1 - clamped * 0.72);
      const visibleFace = resolveVisibleFace(diceFace, "PLAYING", clamped, false);
      for (let f = 1; f <= 6; f += 1) {
        const g = faceGroupRefs.current[f];
        if (g) g.style.opacity = f === visibleFace ? "1" : "0";
      }
      if (dieSvgRef.current) {
        const deg = Math.round(easeOutCubic(clamped) * 720);
        const tiltX = Math.round(Math.sin(clamped * Math.PI * 3) * 18);
        const tiltY = Math.round(Math.cos(clamped * Math.PI * 3) * 16);
        const lift = -Math.round(bounce * 18);
        const scale = (1 + bounce * 0.1).toFixed(3);
        dieSvgRef.current.style.transform = `perspective(480px) translate3d(0, ${lift}px, 0) rotateX(${tiltX}deg) rotateY(${tiltY}deg) rotate(${deg}deg) scale3d(${scale}, ${scale}, 1)`;
      }
      if (dieShadowRef.current) {
        const sx = (1 - bounce * 0.28).toFixed(3);
        dieShadowRef.current.style.transform = `translate3d(0, 0, 0) scale3d(${sx}, 1, 1)`;
        dieShadowRef.current.style.opacity = (0.6 - bounce * 0.28).toFixed(3);
      }
    });
  }, [diceFace, reducedMotion, subscribeProgress, visualState]);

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
        <div className="flex min-h-[196px] w-full flex-col items-center justify-center rounded-2xl border border-[#363c52] bg-[#141720] p-6">
          <svg
            ref={dieSvgRef}
            viewBox="0 0 120 120"
            className="h-32 w-32 select-none"
            role="img"
            aria-label={revealed ? accessibleText : `Dado D6 pronto para condição ${mode}`}
            style={{
              transform: `perspective(480px) translate3d(0, ${-Math.round(arc * 12)}px, 0) rotate(${tumbleDeg}deg) scale3d(${tumbleScale.toFixed(3)}, ${tumbleScale.toFixed(3)}, 1)`,
            }}
          >
            <defs>
              <linearGradient id="czDiceShell" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#264b3a" />
                <stop offset="55%" stopColor="#13251d" />
                <stop offset="100%" stopColor="#0b1511" />
              </linearGradient>
              <linearGradient id="czDiceWell" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#1d2230" />
                <stop offset="100%" stopColor="#0f1219" />
              </linearGradient>
            </defs>
            <g transform="translate(11, 10)">
              <rect x="6" y="10" width="90" height="90" rx="18" fill="#09130f" stroke="#2c3548" strokeWidth="1.5" />
              <rect
                x="4"
                y="4"
                width="90"
                height="90"
                rx="18"
                fill="url(#czDiceShell)"
                stroke={revealed ? "#e5b54d" : "#16b364"}
                strokeWidth="3.2"
              />
              <rect
                x="11"
                y="11"
                width="76"
                height="76"
                rx="13"
                fill="url(#czDiceWell)"
                stroke="rgba(229,181,77,0.35)"
                strokeWidth="1.2"
              />
              {([1, 2, 3, 4, 5, 6] as const).map((faceVal) => (
                <g
                  key={`face-group-${faceVal}`}
                  ref={(el) => {
                    faceGroupRefs.current[faceVal] = el;
                  }}
                  style={{ opacity: faceVal === shownFace ? 1 : 0 }}
                >
                  {PIP_COORDS[faceVal].map(([cx, cy], i) => (
                    <g key={`${faceVal}-${i}`}>
                      <circle cx={cx * 0.96 + 1} cy={cy * 0.96 + 1} r="8.2" fill="#070a0d" />
                      <circle
                        cx={cx * 0.96}
                        cy={cy * 0.96}
                        r="6.8"
                        fill={revealed ? "#e5b54d" : "#16b364"}
                        stroke="#07190f"
                        strokeWidth="0.9"
                      />
                      <circle
                        cx={cx * 0.96 - 1.8}
                        cy={cy * 0.96 - 1.8}
                        r="1.9"
                        fill={revealed ? "#fef3c7" : "#d1fae5"}
                      />
                    </g>
                  ))}
                </g>
              ))}
            </g>
          </svg>
          <div
            ref={dieShadowRef}
            data-testid="dice-ground-shadow"
            aria-hidden="true"
            className="mt-1 h-3 w-24 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(0,0,0,0.62)_0%,rgba(0,0,0,0)_74%)]"
            style={{
              transform: `translate3d(0, 0, 0) scale3d(${(1 - arc * 0.24).toFixed(3)}, 1, 1)`,
              opacity: Number((0.58 - arc * 0.24).toFixed(3)),
            }}
          />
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
        className="flex min-h-[56px] w-full items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-center"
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
