"use client";

import { useEffect, useRef } from "react";
import type { SlotSymbol, VisualPresentationState } from "@/lib/presentation/event-book-types";

export interface EmeraldSlotsVisualProps {
  symbols: readonly [SlotSymbol, SlotSymbol, SlotSymbol];
  targets: readonly string[];
  ruleId: string;
  won: boolean;
  visualState: VisualPresentationState;
  progress: number;
  subscribeProgress?: (listener: (progress: number) => void) => () => void;
  reducedMotion: boolean;
  accessibleText: string;
}

export const SLOT_SYMBOL_RING: readonly SlotSymbol[] = [
  "CHERRY",
  "LEMON",
  "BAR",
  "BELL",
  "DIAMOND",
  "SEVEN",
];

export const SLOT_REEL_STOP_AT = [0.62, 0.8, 1] as const;

export const SLOT_SYMBOL_META: Record<
  SlotSymbol,
  { short: string; labelPt: string; accent: string; hex: number }
> = {
  SEVEN: { short: "777", labelPt: "Sete Dourado", accent: "#e5b54d", hex: 0xe5b54d },
  DIAMOND: { short: "◆", labelPt: "Diamante Esmeralda", accent: "#16b364", hex: 0x16b364 },
  BELL: { short: "▲", labelPt: "Sino Clássico", accent: "#d9a441", hex: 0xd9a441 },
  BAR: { short: "BAR", labelPt: "Barra Dupla", accent: "#b4bcd0", hex: 0xb4bcd0 },
  LEMON: { short: "CIT", labelPt: "Limão Cítrico", accent: "#ca8a04", hex: 0xca8a04 },
  CHERRY: { short: "2×", labelPt: "Cereja Dupla", accent: "#e11d48", hex: 0xe11d48 },
};

export function resolveReelSymbolAtProgress(
  reelIndex: number,
  targetSymbol: SlotSymbol,
  visualState: VisualPresentationState,
  progress: number,
  reducedMotion: boolean,
): { symbol: SlotSymbol; settled: boolean } {
  if (
    visualState === "REVEALING" ||
    visualState === "COMPLETED" ||
    (reducedMotion && (visualState === "PLAYING" || visualState === "PAUSED"))
  ) {
    return { symbol: targetSymbol, settled: true };
  }
  if (visualState !== "PLAYING" && visualState !== "PAUSED") {
    return { symbol: targetSymbol, settled: false };
  }
  const safeProgress = Number.isFinite(progress) ? Math.min(1, Math.max(0, progress)) : 0;
  const stopAt = SLOT_REEL_STOP_AT[reelIndex] ?? 1;
  if (safeProgress >= stopAt) {
    return { symbol: targetSymbol, settled: true };
  }
  const step = Math.floor((safeProgress / stopAt) * (10 + reelIndex * 3)) + reelIndex * 2;
  return {
    symbol: SLOT_SYMBOL_RING[Math.abs(step) % SLOT_SYMBOL_RING.length] ?? targetSymbol,
    settled: false,
  };
}

function SymbolGlyph({ symbol }: { symbol: SlotSymbol }) {
  const meta = SLOT_SYMBOL_META[symbol];
  return (
    <svg viewBox="0 0 64 64" className="h-12 w-12" aria-hidden="true">
      <rect x="4" y="4" width="56" height="56" rx="12" fill="#181a22" stroke={meta.accent} strokeWidth="2.5" />
      {symbol === "DIAMOND" && (
        <polygon points="32,12 50,32 32,52 14,32" fill="#16b364" stroke="#e5b54d" strokeWidth="2" />
      )}
      {symbol === "CHERRY" && (
        <g>
          <path d="M24 34 C28 18, 36 16, 40 34" fill="none" stroke="#16b364" strokeWidth="2.5" />
          <circle cx="23" cy="40" r="8" fill="#e11d48" stroke="#f7f8fa" strokeWidth="1.2" />
          <circle cx="41" cy="40" r="8" fill="#be123c" stroke="#f7f8fa" strokeWidth="1.2" />
          <circle cx="20.5" cy="37" r="2.1" fill="#ffd6de" />
        </g>
      )}
      {symbol === "LEMON" && (
        <g>
          <ellipse cx="32" cy="33" rx="16" ry="11" fill="#eab308" stroke="#fef08a" strokeWidth="1.6" />
          <ellipse cx="28" cy="29" rx="6" ry="2.4" fill="#fef9c3" opacity="0.65" />
          <ellipse cx="44" cy="22" rx="5" ry="2.3" fill="#16b364" />
        </g>
      )}
      {symbol === "BELL" && (
        <path d="M32 14 C23 14, 19 24, 18 39 L46 39 C45 24, 41 14, 32 14 Z M28 43 A4 4 0 0 0 36 43" fill="#e5b54d" stroke="#f7f8fa" strokeWidth="1.3" />
      )}
      {(symbol === "SEVEN" || symbol === "BAR") && (
        <text
          x="32"
          y="33"
          fill={meta.accent}
          fontSize={symbol === "SEVEN" ? "18" : "13"}
          fontWeight="800"
          textAnchor="middle"
          dominantBaseline="central"
        >
          {meta.short}
        </text>
      )}
    </svg>
  );
}

export function EmeraldSlotsSvg({
  symbols,
  targets,
  ruleId,
  won,
  visualState,
  progress,
  subscribeProgress,
  reducedMotion,
  accessibleText,
}: EmeraldSlotsVisualProps) {
  const reelRefs = useRef<Array<HTMLDivElement | null>>([]);
  const labelRefs = useRef<Array<HTMLSpanElement | null>>([]);
  const revealed = visualState === "REVEALING" || visualState === "COMPLETED";

  useEffect(() => {
    if (!subscribeProgress || visualState !== "PLAYING" || reducedMotion) return;
    return subscribeProgress((p) => {
      for (let i = 0; i < 3; i++) {
        const { symbol, settled } = resolveReelSymbolAtProgress(i, symbols[i]!, "PLAYING", p, false);
        const box = reelRefs.current[i];
        const lbl = labelRefs.current[i];
        if (box) {
          const offsetY = settled ? 0 : Math.sin(p * Math.PI * 16 + i) * 4;
          box.style.transform = `translateY(${offsetY.toFixed(2)}px)`;
          box.style.borderColor = settled ? "#16b364" : "#363c52";
        }
        if (lbl) lbl.textContent = symbol;
      }
    });
  }, [reducedMotion, subscribeProgress, symbols, visualState]);

  return (
    <div data-testid="slots-svg-stage" className="flex flex-col items-center gap-4">
      <div
        role="img"
        aria-label={revealed ? accessibleText : "Máquina de três cilindros 3x1 pronta para demonstração"}
        className="w-full max-w-[380px] rounded-2xl border-2 border-[#e5b54d]/60 bg-[#141720] p-4 shadow-[var(--elev-2)]"
      >
        <div className="mb-2 flex items-center justify-between text-[11px] font-bold uppercase tracking-[0.06em] text-[#e5b54d]">
          <span>Cilindros 3×1</span>
          <span>Linha Central</span>
        </div>

        <div className="relative grid grid-cols-3 gap-2.5 rounded-xl border border-[#363c52] bg-[#161924] p-3 shadow-inner">
          {/* Marcador da linha central com pontas douradas */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-1 top-1/2 h-0.5 -translate-y-1/2 bg-[#e5b54d]/45"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-3 top-3 h-3 rounded-t-lg bg-gradient-to-b from-black/45 to-transparent"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-3 bottom-3 h-3 rounded-b-lg bg-gradient-to-t from-black/45 to-transparent"
          />

          {symbols.map((targetSym, idx) => {
            const { symbol, settled } = resolveReelSymbolAtProgress(
              idx,
              targetSym,
              visualState,
              progress,
              reducedMotion,
            );
            const highlighted = revealed && targets.includes(`reel:${idx}`);
            const meta = SLOT_SYMBOL_META[symbol];

            return (
              <div
                key={`reel-${idx}`}
                ref={(el) => {
                  reelRefs.current[idx] = el;
                }}
                data-testid={`slot-reel-${idx}`}
                className={`relative z-[1] flex flex-col items-center gap-2 rounded-xl border p-2.5 ${
                  highlighted
                    ? "border-[#e5b54d] bg-[#162b22] ring-2 ring-[#e5b54d]/40"
                    : settled
                      ? "border-[#16b364]/60 bg-[#181a22]"
                      : "border-[#363c52] bg-[#181a22]"
                }`}
              >
                <span className="text-[10px] font-bold uppercase tracking-[0.05em] text-[#b4bcd0]">
                  Rolo {idx + 1}
                </span>
                <SymbolGlyph symbol={symbol} />
                <span
                  ref={(el) => {
                    labelRefs.current[idx] = el;
                  }}
                  className="text-center text-xs font-extrabold tracking-[0.02em] text-[#f7f8fa]"
                >
                  {symbol}
                </span>
                <span className="sr-only">{meta.labelPt}</span>
              </div>
            );
          })}
        </div>
      </div>

      <div
        data-testid="slots-accessible-summary"
        className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 text-center"
      >
        {revealed ? (
          <p className="text-sm font-bold text-[var(--foreground)]">
            Combinação confirmada:{" "}
            <span className="text-[var(--accent-gold)]">{symbols.join(" | ")}</span> · Regra {ruleId} ·{" "}
            {won ? "Condição atendida" : "Sem combinação premiada"}
          </p>
        ) : (
          <p className="text-xs font-semibold text-[var(--muted-foreground)]">
            Três rolos sincronizados · Aguardando execução do EventBook.
          </p>
        )}
      </div>
    </div>
  );
}
