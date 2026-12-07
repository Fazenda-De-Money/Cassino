"use client";

import { useRef } from "react";
import { X } from "lucide-react";
import { useModalAccessibility } from "@/components/layout/mobile/useModalAccessibility";
import { AnimatedTabularNumber } from "./NumericAnimationLab";

export interface NeutralResultOverlayProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly returnFocusRef: React.RefObject<HTMLButtonElement | null>;
  readonly inertTargetId: string;
  readonly title: string;
  readonly subtitle: string;
  readonly valueMinor: number;
  readonly reducedMotion: boolean;
}

/**
 * Overlay temático neutro para apresentação de resultados sintéticos predefinidos.
 * Duração e apresentação visual permanecem constantes independentemente do valor exibido.
 */
export function NeutralResultOverlay({
  open,
  onClose,
  returnFocusRef,
  inertTargetId,
  title,
  subtitle,
  valueMinor,
  reducedMotion,
}: NeutralResultOverlayProps) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useModalAccessibility({
    open,
    panelRef,
    initialFocusRef: closeRef,
    returnFocusRef,
    inertTargetId,
    autoCloseMinWidthPx: 99999,
    onClose,
  });

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="neutral-overlay-title"
        data-testid="neutral-result-overlay-14d2"
        className={`relative w-full max-w-sm overflow-hidden rounded-3xl border-2 border-[#d4a448] bg-[linear-gradient(180deg,#121a16_0%,#0b100e_100%)] p-5 text-center text-[#fef3c7] shadow-[0_0_50px_rgba(212,164,72,0.28)] ${
          reducedMotion ? "" : "transition-transform duration-200"
        }`}
      >
        {/* Ornamento superior SVG esculpido em bronze e esmeralda */}
        <svg
          aria-hidden="true"
          viewBox="0 0 320 28"
          className="mx-auto mb-2 h-6 w-60"
        >
          <path d="M10 14 H125 L160 4 L195 14 H310" fill="none" stroke="#d4a448" strokeWidth="2" />
          <polygon points="160,3 170,14 160,25 150,14" fill="#22c55e" stroke="#fef08a" strokeWidth="1.5" />
        </svg>

        <button
          ref={closeRef}
          type="button"
          aria-label="Fechar apresentação neutra"
          onClick={onClose}
          className="absolute top-3 right-3 inline-flex h-10 w-10 items-center justify-center rounded-xl border border-[#4a3a1c] bg-[#161e1a] text-[#fef3c7]"
        >
          <X aria-hidden="true" className="h-4 w-4" />
        </button>

        <p className="text-[11px] font-extrabold uppercase tracking-[0.14em] text-[#86efac]">
          Apresentação Sintética Neutra
        </p>
        <h2 id="neutral-overlay-title" className="mt-1 text-lg font-extrabold text-[#fef3c7]">
          {title}
        </h2>
        <p className="mt-1 text-xs font-medium text-[#cbd5e1]">{subtitle}</p>

        <div className="my-4 rounded-2xl border border-[#a1782e] bg-[#080d0b] px-4 py-3.5 shadow-inner">
          <AnimatedTabularNumber
            valueMinor={valueMinor}
            durationMs={620}
            reducedMotion={reducedMotion}
            testId="neutral-overlay-counter"
            className="justify-center text-3xl font-black tracking-tight text-[#fde68a]"
          />
        </div>

        <p className="mb-4 text-[11px] text-[#94a3b8]">
          Valor de teste predefinido (FCRED fictício · sem escalonamento de celebração)
        </p>

        <button
          type="button"
          data-testid="neutral-overlay-confirm-btn"
          onClick={onClose}
          className="inline-flex min-h-11 w-full items-center justify-center rounded-xl border border-[#e5b54d] bg-[#15803d] px-4 text-sm font-extrabold text-[#fefce8] hover:bg-[#166534]"
        >
          Retornar ao Palco
        </button>
      </div>
    </div>
  );
}
