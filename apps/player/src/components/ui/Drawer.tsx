"use client";

import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";
import { Button } from "./Button";

export function Drawer({
  open,
  title,
  onClose,
  side = "left",
  children,
}: {
  open: boolean;
  title: string;
  onClose: () => void;
  side?: "left" | "right";
  children: ReactNode;
}) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useEffect(() => {
    if (!open) return;
    closeRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const offX = side === "left" ? -320 : 320;

  return (
    <AnimatePresence>
      {open ? (
        <div className="fixed inset-0 z-[var(--z-drawer-panel,55)]">
          <motion.div
            aria-hidden="true"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={onClose}
            className="fixed inset-0 z-[var(--z-drawer-backdrop,50)] bg-black/70"
          />
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-labelledby={titleId}
            initial={{ x: offX }}
            animate={{ x: 0 }}
            exit={{ x: offX }}
            transition={{ duration: 0.24, ease: [0.2, 0.8, 0.2, 1] }}
            className={`fixed inset-y-0 ${side === "left" ? "left-0 border-r" : "right-0 border-l"} z-[var(--z-drawer-panel,55)] flex w-[min(320px,88vw)] flex-col overflow-y-auto border-[var(--border)] bg-[var(--card)] p-4 shadow-[var(--elev-2)]`}
          >
            <div className="mb-4 flex items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
              <h2 id={titleId} className="text-base font-bold text-[var(--foreground)]">
                {title}
              </h2>
              <Button ref={closeRef} variant="ghost" aria-label="Fechar painel" onClick={onClose} className="min-w-11 px-3">
                <X aria-hidden="true" className="h-4 w-4" />
              </Button>
            </div>
            {children}
          </motion.aside>
        </div>
      ) : null}
    </AnimatePresence>
  );
}
