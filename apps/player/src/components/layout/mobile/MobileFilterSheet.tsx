"use client";

import { useRef } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { Button } from "@/components/ui/Button";
import type { MobileFilterSheetProps } from "./types";
import { useModalAccessibility } from "./useModalAccessibility";

/**
 * Generic visual sheet container for mobile/tablet filters (`< 1024px`).
 * Leaves filter criteria and state ownership entirely to caller (`children`, `onClear`, `onApply`).
 */
export function MobileFilterSheet({
  id,
  open,
  title,
  summaryText,
  inertTargetId,
  returnFocusRef,
  onClose,
  onClear,
  onApply,
  clearLabel = "Limpar",
  applyLabel = "Aplicar",
  children,
}: MobileFilterSheetProps) {
  const sheetRef = useRef<HTMLDivElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const titleId = `${id}-title`;

  useModalAccessibility({
    open,
    panelRef: sheetRef,
    initialFocusRef: closeBtnRef,
    returnFocusRef,
    inertTargetId,
    onClose,
  });

  if (!open) return null;

  const sheetMarkup = (
    <div className="cz-mobile-only fixed inset-0 z-[60] lg:hidden">
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 z-[50] bg-black/65"
      />

      <div
        ref={sheetRef}
        id={id}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="cz-mobile-surface cz-filter-sheet fixed inset-0 z-[60] flex flex-col bg-[var(--background)] md:inset-y-4 md:left-auto md:right-4 md:h-auto md:w-[400px] md:rounded-lg md:border md:border-[var(--border)] md:shadow-[var(--elev-2)]"
      >
        <div className="cz-pt-safe flex items-center justify-between gap-2 border-b border-[var(--border)] bg-[var(--card)] px-4 pb-3">
          <h2 id={titleId} className="text-base font-semibold text-[var(--foreground)]">
            {title}
          </h2>
          <Button
            ref={closeBtnRef}
            variant="secondary"
            aria-label="Fechar filtros"
            onClick={onClose}
            className="min-h-11 min-w-11 border-[var(--border)] bg-[var(--popover)] px-0"
          >
            <X aria-hidden="true" className="h-5 w-5" />
          </Button>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4">{children}</div>

        <div className="cz-pb-safe border-t border-[var(--border)] bg-[var(--card)] px-4 pt-3">
          {summaryText ? (
            <p className="mb-2 text-center text-xs font-medium text-[var(--muted-foreground)]">
              {summaryText}
            </p>
          ) : null}
          <div className="flex items-center gap-3">
            {onClear ? (
              <Button
                variant="secondary"
                onClick={onClear}
                className="min-h-12 flex-1 border-[var(--border)] bg-[var(--popover)] font-bold"
              >
                {clearLabel}
              </Button>
            ) : null}
            <Button
              variant="primary"
              onClick={onApply ?? onClose}
              className="min-h-12 flex-[1.35] font-bold hover:bg-[var(--primary-hover)]"
            >
              {applyLabel}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );

  return typeof document !== "undefined" ? createPortal(sheetMarkup, document.body) : sheetMarkup;
}
