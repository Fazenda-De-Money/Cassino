"use client";

import { Menu } from "lucide-react";
import { Button } from "@/components/ui/Button";
import { cn } from "@/lib/cn";
import type { HamburgerButtonProps } from "./types";

/**
 * Accessible touch hamburger trigger strictly visible below 1024px (`lg:hidden`).
 * Guarantees >=44px target size (48px on standard height; 44px on short landscape).
 */
export function HamburgerButton({
  open,
  controlsId,
  onToggle,
  ariaLabelOpen = "Abrir menu de navegação",
  ariaLabelClose = "Fechar menu de navegação",
  className,
  buttonRef,
}: HamburgerButtonProps) {
  return (
    <Button
      ref={buttonRef}
      variant="secondary"
      aria-label={open ? ariaLabelClose : ariaLabelOpen}
      aria-controls={controlsId}
      aria-expanded={open}
      onClick={onToggle}
      className={cn(
        "cz-mobile-only cz-hamburger-btn h-12 w-12 min-h-11 min-w-11 border-[var(--border)] bg-[var(--popover)] px-0 text-[var(--foreground)] hover:opacity-90 lg:hidden",
        className,
      )}
    >
      <Menu aria-hidden="true" className="h-5 w-5 shrink-0" />
    </Button>
  );
}
