"use client";

import { CheckCircle2, Info, X } from "lucide-react";
import { useRef, type RefObject } from "react";
import { useModalAccessibility } from "@/components/layout/mobile/useModalAccessibility";
import { formatFcredMinor } from "./AnimatedFcredCounter";

export interface NeutralResultOverlayProps {
  open: boolean;
  onClose: () => void;
  returnFocusRef: RefObject<HTMLElement | null>;
  inertTargetId: string;
  won: boolean;
  ruleLabel: string;
  combination: string;
  multiplierRational: string;
  demoDeltaMinor: number;
  creditsAfterMinor: number;
}

export function NeutralResultOverlay({
  open,
  onClose,
  returnFocusRef,
  inertTargetId,
  won,
  ruleLabel,
  combination,
  multiplierRational,
  demoDeltaMinor,
  creditsAfterMinor,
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
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="poc-result-overlay-title"
        data-testid="poc-neutral-result-overlay"
        className="w-full max-w-sm rounded-2xl border border-[var(--accent-gold)]/50 bg-[var(--card)] p-4 text-[var(--foreground)] shadow-2xl"
      >
        <div className="mb-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {won ? (
              <CheckCircle2 aria-hidden="true" className="h-5 w-5 text-[#16b364]" />
            ) : (
              <Info aria-hidden="true" className="h-5 w-5 text-[var(--accent-gold)]" />
            )}
            <h2 id="poc-result-overlay-title" className="text-base font-extrabold">
              Resumo da Demonstração
            </h2>
          </div>
          <button
            ref={closeRef}
            type="button"
            aria-label="Fechar resumo da rodada"
            onClick={onClose}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[var(--border)] bg-[var(--popover)] text-[var(--foreground)]"
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 text-sm">
          <div className="flex justify-between gap-2">
            <span className="text-[var(--muted-foreground)]">Combinação</span>
            <strong className="font-mono text-xs sm:text-sm">{combination}</strong>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-[var(--muted-foreground)]">Regra / Razão</span>
            <strong>{ruleLabel} ({multiplierRational})</strong>
          </div>
          <div className="flex justify-between gap-2">
            <span className="text-[var(--muted-foreground)]">Variação Fictícia</span>
            <strong className="font-mono tabular-nums">{formatFcredMinor(demoDeltaMinor, true)} FCRED</strong>
          </div>
          <div className="flex justify-between gap-2 border-t border-[var(--border)] pt-2">
            <span className="text-[var(--muted-foreground)]">Saldo Fictício</span>
            <strong className="font-mono tabular-nums">{formatFcredMinor(creditsAfterMinor)} FCRED</strong>
          </div>
        </div>

        <p className="mt-3 text-center text-[11px] font-medium text-[var(--muted-foreground)]">
          Fixture sintética local · Créditos FCRED sem valor monetário ou conexão ao ledger.
        </p>

        <button
          type="button"
          onClick={onClose}
          className="mt-3 flex min-h-11 w-full items-center justify-center rounded-xl bg-[var(--primary)] px-4 text-sm font-extrabold text-[var(--primary-foreground)] hover:bg-[var(--primary-hover)]"
        >
          Continuar
        </button>
      </div>
    </div>
  );
}
