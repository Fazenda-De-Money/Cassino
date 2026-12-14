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

function CoinFaceSvg({ side }: { side: "CARA" | "COROA" }) {
  const gradId = `czGoldRim-${side}`;
  const faceFillId = `czFaceFill-${side}`;

  return (
    <svg viewBox="0 0 160 160" aria-hidden="true" className="h-full w-full select-none">
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#fff1bf" />
          <stop offset="35%" stopColor="#e5b54d" />
          <stop offset="72%" stopColor="#b98622" />
          <stop offset="100%" stopColor="#7a530f" />
        </linearGradient>
        <radialGradient id={faceFillId} cx="36%" cy="30%" r="72%">
          <stop offset="0%" stopColor={side === "CARA" ? "#264d3b" : "#31384c"} />
          <stop offset="65%" stopColor={side === "CARA" ? "#132920" : "#1c202e"} />
          <stop offset="100%" stopColor={side === "CARA" ? "#1C1E21" : "#121212"} />
        </radialGradient>
      </defs>
      <circle cx="80" cy="80" r="70" fill="#2c1f09" stroke={`url(#${gradId})`} strokeWidth="5" />
      <circle cx="80" cy="80" r="65" fill="none" stroke="#f7e2a8" strokeWidth="1.3" strokeDasharray="3 5.5" />
      <circle cx="80" cy="80" r="60" fill="#1C1E21" stroke="#B88245" strokeWidth="2" />
      <circle
        cx="80"
        cy="80"
        r="53"
        fill={`url(#${faceFillId})`}
        stroke={side === "CARA" ? "#B88245" : "#E4B779"}
        strokeWidth="1.6"
      />
      <circle cx="80" cy="80" r="47" fill="none" stroke="rgba(228,183,121,0.3)" strokeWidth="0.9" strokeDasharray="2 3" />

      {side === "CARA" ? (
        <g>
          <polygon points="80,34 108,61 80,88 52,61" fill="#B88245" stroke="#E4B779" strokeWidth="2" />
          <polygon points="80,34 108,61 80,61" fill="#E4B779" opacity="0.55" />
          <polygon points="80,46 95,61 80,76 65,61" fill="#7A4A1E" />
        </g>
      ) : (
        <g>
          <path
            d="M50 78 L56 44 L71 58 L80 39 L89 58 L104 44 L110 78 Z"
            fill={`url(#${gradId})`}
            stroke="#F2EDE7"
            strokeWidth="1.4"
          />
          <circle cx="56" cy="42" r="2.6" fill="#E4B779" />
          <circle cx="80" cy="37" r="3" fill="#E4B779" />
          <circle cx="104" cy="42" r="2.6" fill="#E4B779" />
        </g>
      )}

      <text
        x="80"
        y="112"
        fill="#f7f8fa"
        fontSize="16"
        fontWeight="800"
        letterSpacing="1.2"
        textAnchor="middle"
        dominantBaseline="central"
      >
        {side}
      </text>
    </svg>
  );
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
  const coinBodyRef = useRef<HTMLDivElement | null>(null);
  const coinShadowRef = useRef<HTMLDivElement | null>(null);
  const coinFrontSheenRef = useRef<HTMLDivElement | null>(null);
  const coinBackSheenRef = useRef<HTMLDivElement | null>(null);
  const revealed = visualState === "REVEALING" || visualState === "COMPLETED";
  const isSpinning = visualState === "PLAYING" && !reducedMotion;

  const startDeg = choice === "COROA" ? 180 : 0;
  const targetSpinsDeg = face === "CARA" ? 1080 : 1260;

  useEffect(() => {
    if (!subscribeProgress || visualState !== "PLAYING" || reducedMotion) return;
    return subscribeProgress((p) => {
      const clamped = Math.min(1, Math.max(0, p));
      const eased = 1 - Math.pow(1 - clamped, 4);
      const deg = startDeg + eased * (targetSpinsDeg - startDeg);
      const arc = Math.sin(clamped * Math.PI) * (1 - clamped * 0.15);
      const y = -arc * 24;
      if (coinBodyRef.current) {
        coinBodyRef.current.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0) rotateY(${deg.toFixed(2)}deg)`;
      }
      if (coinShadowRef.current) {
        const sx = (1 - arc * 0.28).toFixed(3);
        coinShadowRef.current.style.transform = `translate3d(0, 0, 0) scale3d(${sx}, 1, 1)`;
        coinShadowRef.current.style.opacity = (0.58 - arc * 0.26).toFixed(3);
      }
      const sheenAlpha = (0.18 + Math.abs(Math.sin((deg * Math.PI) / 180)) * 0.72).toFixed(3);
      const sheenShift = (Math.cos((deg * Math.PI) / 180) * 6).toFixed(2);
      if (coinFrontSheenRef.current) {
        coinFrontSheenRef.current.style.opacity = sheenAlpha;
        coinFrontSheenRef.current.style.transform = `translate3d(${sheenShift}px, 0, 0)`;
      }
      if (coinBackSheenRef.current) {
        coinBackSheenRef.current.style.opacity = sheenAlpha;
        coinBackSheenRef.current.style.transform = `translate3d(${sheenShift}px, 0, 0)`;
      }
    });
  }, [reducedMotion, startDeg, subscribeProgress, targetSpinsDeg, visualState]);

  const staticFace: "CARA" | "COROA" = revealed ? face : choice === "COROA" ? "COROA" : "CARA";
  const staticDeg = isSpinning
    ? startDeg + easeOutCubic(progress) * (targetSpinsDeg - startDeg)
    : staticFace === "COROA"
      ? 180
      : 0;
  const staticArc = isSpinning ? Math.sin(Math.min(1, Math.max(0, progress)) * Math.PI) : 0;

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
        <div className="flex min-h-[196px] w-full flex-col items-center justify-center rounded-2xl border border-[#363c52] bg-[#141720] p-6">
          <div
            data-testid="coinflip-visual"
            role="img"
            aria-label={revealed ? accessibleText : `Moeda Cara ou Coroa pronta · escolha ${choice}`}
            className="cz-coin-scene flex flex-col items-center"
          >
            <div
              ref={coinBodyRef}
              data-testid="coinflip-3d-body"
              className="cz-coin-body h-36 w-36"
              style={{
                transform: `translate3d(0, ${(-staticArc * 18).toFixed(2)}px, 0) rotateY(${staticDeg.toFixed(2)}deg)`,
              }}
            >
              {[-2, 0, 2].map((zOffset) => (
                <div
                  key={zOffset}
                  data-testid="coinflip-rim-edge"
                  aria-hidden="true"
                  className="cz-coin-rim-layer"
                  style={{ transform: `translateZ(${zOffset}px)` }}
                />
              ))}
              <div className="cz-coin-face cz-coin-face-front">
                <CoinFaceSvg side="CARA" />
                <div ref={coinFrontSheenRef} aria-hidden="true" className="cz-coin-sheen opacity-25" />
              </div>
              <div className="cz-coin-face cz-coin-face-back">
                <CoinFaceSvg side="COROA" />
                <div ref={coinBackSheenRef} aria-hidden="true" className="cz-coin-sheen opacity-25" />
              </div>
            </div>
            <div
              ref={coinShadowRef}
              aria-hidden="true"
              className="mt-2 h-3 w-24 rounded-full bg-[radial-gradient(ellipse_at_center,rgba(0,0,0,0.72)_0%,rgba(0,0,0,0)_74%)]"
              style={{
                transform: `translate3d(0, 0, 0) scale3d(${(1 - staticArc * 0.28).toFixed(3)}, 1, 1)`,
                opacity: Number((0.55 - staticArc * 0.25).toFixed(3)),
              }}
            />
          </div>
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
        className="flex min-h-[56px] w-full items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-center"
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
