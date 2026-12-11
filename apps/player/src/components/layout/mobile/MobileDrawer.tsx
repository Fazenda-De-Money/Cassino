"use client";

import { useRef } from "react";
import { X } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import { BRAND } from "@/config/brand";
import type { MobileDrawerProps } from "./types";
import { useModalAccessibility } from "./useModalAccessibility";

/**
 * Drawer lateral Esmeralda Clássica (< 1024px) com focus trap, inert, Escape e fechamento >= 1024px.
 */
export function MobileDrawer({
  id,
  open,
  title = BRAND.name,
  groups,
  currentPath,
  inertTargetId,
  returnFocusRef,
  onClose,
  authSlot,
  footerSlot,
}: MobileDrawerProps) {
  const panelRef = useRef<HTMLElement | null>(null);
  const closeBtnRef = useRef<HTMLButtonElement | null>(null);
  const titleId = `${id}-title`;

  useModalAccessibility({
    open,
    panelRef,
    initialFocusRef: closeBtnRef,
    returnFocusRef,
    inertTargetId,
    onClose,
  });

  if (!open) return null;

  return (
    <div className="cz-mobile-only fixed inset-0 z-[55] lg:hidden">
      <div
        aria-hidden="true"
        onClick={onClose}
        className="fixed inset-0 z-[50] bg-black/70"
      />

      <aside
        ref={panelRef}
        id={id}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="cz-mobile-surface cz-drawer-panel cz-pt-safe cz-pb-safe fixed inset-y-0 left-0 z-[55] flex w-[min(304px,86vw)] flex-col gap-4 overflow-y-auto border-r border-[var(--border)] bg-[var(--card)] px-4 shadow-[var(--elev-2)] md:w-[320px]"
      >
        <div className="flex items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
          <div className="flex items-center gap-2.5">
            <span
              aria-hidden="true"
              className="inline-grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-gradient-to-br from-[#16b364] to-[#0f8a4b] text-sm font-extrabold text-[#06180e]"
            >
              ◆
            </span>
            <h2 id={titleId} className="text-[19px] font-normal tracking-[-0.02em] text-[var(--foreground)]">
              <span className="sr-only">{title} — </span>
              core<strong className="font-bold">zero</strong>
              <span className="font-extrabold text-[var(--primary)]">.</span>
            </h2>
          </div>
          <Button
            ref={closeBtnRef}
            variant="secondary"
            aria-label="Fechar menu de navegação"
            onClick={onClose}
            className="min-h-11 min-w-11 border-[var(--border)] bg-[var(--popover)] px-0"
          >
            <X aria-hidden="true" className="h-5 w-5" />
          </Button>
        </div>

        {authSlot ? (
          <div className="grid grid-cols-2 gap-2" onClick={onClose}>
            {authSlot}
          </div>
        ) : null}

        <nav aria-label="Navegação lateral mobile e tablet" className="flex flex-1 flex-col gap-5">
          {groups.map((group) => (
            <div key={group.id} className="space-y-1.5">
              <p className="px-2 text-xs font-bold uppercase tracking-[0.04em] text-[var(--muted-foreground)]">
                {group.heading}
              </p>
              <ul className="space-y-1.5">
                {group.items.map((item) => {
                  const active =
                    currentPath === item.href ||
                    (item.href !== "/" && currentPath.startsWith(`${item.href}/`));
                  return (
                    <li key={item.id}>
                      <Link
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        onClick={onClose}
                        className={cn(
                          "flex min-h-12 items-center rounded-lg border px-3.5 py-2 text-sm font-bold transition-colors duration-150",
                          active
                            ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]"
                            : "border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] hover:bg-[var(--popover)]",
                        )}
                      >
                        {item.label}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>

        {footerSlot ? (
          <div className="border-t border-[var(--border)] pt-3 text-xs text-[var(--muted-foreground)]">
            {footerSlot}
          </div>
        ) : null}
      </aside>
    </div>
  );
}
