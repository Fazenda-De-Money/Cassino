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
            <defs>
              <linearGradient id="czGoldRim" x1="0" y1="0" x2="1" y2="1">
                <stop offset="0%" stopColor="#fbe39c" />
                <stop offset="50%" stopColor="#e5b54d" />
                <stop offset="100%" stopColor="#996b17" />
              </linearGradient>
              <radialGradient id="czCaraFace" cx="40%" cy="35%" r="70%">
                <stop offset="0%" stopColor="#1e3d2f" />
                <stop offset="100%" stopColor="#0f1f18" />
              </radialGradient>
              <radialGradient id="czCoroaFace" cx="40%" cy="35%" r="70%">
                <stop offset="0%" stopColor="#272c3c" />
                <stop offset="100%" stopColor="#151822" />
              </radialGradient>
            </defs>
            {/* Sombra projetada e espessura da moeda metálica */}
            <ellipse cx="80" cy="152" rx="44" ry="5" fill="rgba(0,0,0,0.45)" />
            <circle cx="84" cy="83" r="69" fill="#6b4910" />
            <circle cx="80" cy="80" r="70" fill="#2c1f09" stroke="url(#czGoldRim)" strokeWidth="4.2" />
            <circle cx="80" cy="80" r="65" fill="none" stroke="#f7e2a8" strokeWidth="1.3" strokeDasharray="3 5.5" />
            <circle cx="80" cy="80" r="60" fill="#141720" stroke="#d9a441" strokeWidth="2" />
            <circle
              cx="80"
              cy="80"
              r="53"
              fill={shownFace === "CARA" ? "url(#czCaraFace)" : "url(#czCoroaFace)"}
              stroke={shownFace === "CARA" ? "#16b364" : "#e5b54d"}
              strokeWidth="1.6"
            />
            <circle cx="80" cy="80" r="47" fill="none" stroke="rgba(229,181,77,0.3)" strokeWidth="0.9" strokeDasharray="2 3" />

            {shownFace === "CARA" ? (
              <g>
                <polygon
                  points="80,34 108,61 80,88 52,61"
                  fill="#16b364"
                  stroke="#e5b54d"
                  strokeWidth="2"
                />
                <polygon points="80,34 108,61 80,61" fill="#34d399" opacity="0.55" />
                <polygon points="80,46 95,61 80,76 65,61" fill="#0d7a47" />
              </g>
            ) : (
              <g>
                <path
                  d="M50 78 L56 44 L71 58 L80 39 L89 58 L104 44 L110 78 Z"
                  fill="url(#czGoldRim)"
                  stroke="#f7f8fa"
                  strokeWidth="1.4"
                />
                <circle cx="56" cy="42" r="2.6" fill="#16b364" />
                <circle cx="80" cy="37" r="3" fill="#16b364" />
                <circle cx="104" cy="42" r="2.6" fill="#16b364" />
              </g>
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
