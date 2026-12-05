"use client";

import { useEffect, useRef } from "react";
import { easeOutCubic } from "@/lib/motion/motion-tokens";
import type { VisualPresentationState } from "@/lib/presentation/event-book-types";

export interface EmeraldCoinStageProps {
  face: "CARA" | "COROA";
  choice: string;
  won: boolean;
  visualState: VisualPresentationState;
  progress: number;
  subscribeProgress?: (listener: (progress: number) => void) => () => void;
  reducedMotion: boolean;
  useFallback: boolean;
  accessibleText: string;
}

export function EmeraldCoinStage({
  face,
  choice,
  won,
  visualState,
  progress,
  subscribeProgress,
  reducedMotion,
  useFallback,
  accessibleText,
}: EmeraldCoinStageProps) {
  const coinSvgRef = useRef<SVGSVGElement | null>(null);
  const coinTextRef = useRef<SVGTextElement | null>(null);
  const revealed = visualState === "REVEALING" || visualState === "COMPLETED";
  const isSpinning = visualState === "PLAYING" && !reducedMotion;
  const phaseRad = isSpinning ? easeOutCubic(progress) * Math.PI * 6 : 0;
  const cosVal = Math.cos(phaseRad);
  const scaleX = isSpinning ? Math.max(0.18, Math.abs(cosVal)) : 1;
  const liftY = isSpinning ? -Math.round(Math.sin(progress * Math.PI) * 16) : 0;

  useEffect(() => {
    if (!subscribeProgress || visualState !== "PLAYING" || reducedMotion) return;
    return subscribeProgress((p) => {
      const rad = easeOutCubic(p) * Math.PI * 6;
      const c = Math.cos(rad);
      const sx = Math.max(0.18, Math.abs(c)).toFixed(3);
      const y = -Math.round(Math.sin(p * Math.PI) * 16);
      if (coinSvgRef.current) {
        coinSvgRef.current.style.transform = `perspective(420px) translateY(${y}px) scaleX(${sx})`;
      }
      if (coinTextRef.current) {
        coinTextRef.current.textContent = p >= 0.85 ? face : c >= 0 ? "CARA" : "COROA";
      }
    });
  }, [face, reducedMotion, subscribeProgress, visualState]);

  const shownFace: "CARA" | "COROA" = isSpinning
    ? progress >= 0.85
      ? face
      : cosVal >= 0
        ? "CARA"
        : "COROA"
    : revealed
      ? face
      : choice === "COROA"
        ? "COROA"
        : "CARA";

  return (
    <div data-testid="coinflip-stage" className="flex flex-col items-center gap-4">
      {useFallback ? (
        <div
          data-testid="coinflip-text-fallback"
          className="w-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 text-center"
        >
          <p className="text-xs font-bold uppercase tracking-[0.06em] text-[var(--accent-gold)]">
            Resumo Textual Acessível · Cara ou Coroa
          </p>
          <p className="mt-2 font-[var(--font-display)] text-3xl font-extrabold text-[var(--foreground)]">
            {revealed ? face : "Aguardando lançamento"}
          </p>
          <p className="mt-1 text-sm text-[var(--muted-foreground)]">
            Escolha de comparação: {choice} · Distribuição binomial 50% / 50%.
          </p>
        </div>
      ) : (
        <div className="flex min-h-[190px] w-full items-center justify-center rounded-2xl border border-[#363c52] bg-[#141720] p-6">
          <svg
            ref={coinSvgRef}
            viewBox="0 0 160 160"
            className="h-40 w-40 select-none"
            role="img"
            aria-label={revealed ? accessibleText : `Moeda Cara ou Coroa pronta · escolha ${choice}`}
            style={{
              transform: `perspective(420px) translateY(${liftY}px) scaleX(${scaleX.toFixed(3)})`,
            }}
          >
            {/* Aro dourado chanfrado com borda serrilhada */}
            <circle cx="80" cy="80" r="70" fill="#2c1f09" stroke="#e5b54d" strokeWidth="4" />
            <circle cx="80" cy="80" r="65" fill="none" stroke="#f7e2a8" strokeWidth="1.2" strokeDasharray="3 5.5" />
            <circle cx="80" cy="80" r="61" fill="#181a22" stroke="#d9a441" strokeWidth="2" />
            <circle
              cx="80"
              cy="80"
              r="54"
              fill={shownFace === "CARA" ? "#162b22" : "#222532"}
              stroke={shownFace === "CARA" ? "#16b364" : "#e5b54d"}
              strokeWidth="1.5"
            />

            {shownFace === "CARA" ? (
              <polygon
                points="80,36 106,62 80,88 54,62"
                fill="#16b364"
                stroke="#e5b54d"
                strokeWidth="2"
              />
            ) : (
              <path
                d="M52 78 L58 46 L72 60 L80 42 L88 60 L102 46 L108 78 Z"
                fill="#e5b54d"
                stroke="#f7f8fa"
                strokeWidth="1.5"
              />
            )}

            <text
              ref={coinTextRef}
              x="80"
              y="112"
              fill="#f7f8fa"
              fontSize="16"
              fontWeight="800"
              letterSpacing="1.2"
              textAnchor="middle"
              dominantBaseline="central"
            >
              {shownFace}
            </text>
          </svg>
        </div>
      )}

      {/* Comparação binomial 50 / 50 */}
      <div className="grid w-full grid-cols-2 gap-2" aria-label="Distribuição binomial 50% por face">
        {(["CARA", "COROA"] as const).map((side) => {
          const active = revealed && face === side;
          return (
            <div
              key={side}
              className={`rounded-lg border px-3 py-2 text-center ${
                active
                  ? "border-[var(--accent-gold)] bg-[var(--popover)] text-[var(--accent-gold)] ring-1 ring-[var(--accent-gold)]"
                  : "border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)]"
              }`}
            >
              <span className="text-xs font-extrabold">{side}</span>
              <span className="ml-2 text-xs text-[var(--muted-foreground)]">1/2 (50%)</span>
            </div>
          );
        })}
      </div>

      <div
        data-testid="coinflip-accessible-summary"
        className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-center"
      >
        {revealed ? (
          <p className="text-sm font-bold text-[var(--foreground)]">
            Face confirmada: <span className="text-[var(--accent-gold)]">{face}</span> · Comparado com{" "}
            {choice} · {won ? "Condição atendida" : "Condição não atendida"}
          </p>
        ) : (
          <p className="text-xs font-semibold text-[var(--muted-foreground)]">
            Duas faces distintas (CARA e COROA) · p = 1/2 por face · Escolha {choice}.
          </p>
        )}
      </div>
    </div>
  );
}
