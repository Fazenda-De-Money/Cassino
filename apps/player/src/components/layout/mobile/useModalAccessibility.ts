"use client";

import { useEffect, useRef, type RefObject } from "react";
import { MOBILE_DRAWER_BREAKPOINT_PX } from "./types";

const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

export function useModalAccessibility({
  open,
  panelRef,
  initialFocusRef,
  returnFocusRef,
  inertTargetId,
  autoCloseMinWidthPx = MOBILE_DRAWER_BREAKPOINT_PX,
  onClose,
}: {
  open: boolean;
  panelRef: RefObject<HTMLElement | null>;
  initialFocusRef: RefObject<HTMLElement | null>;
  returnFocusRef?: RefObject<HTMLElement | null>;
  inertTargetId?: string;
  autoCloseMinWidthPx?: number;
  onClose: () => void;
}): void {
  const wasOpenRef = useRef(false);

  useEffect(() => {
    const target = inertTargetId ? document.getElementById(inertTargetId) : null;
    if (open) {
      document.body.classList.add("cz-drawer-locked");
      if (target) {
        if ("inert" in target) target.inert = true;
        target.setAttribute("aria-hidden", "true");
      }
      initialFocusRef.current?.focus();
    } else {
      document.body.classList.remove("cz-drawer-locked");
      if (target) {
        if ("inert" in target) target.inert = false;
        target.removeAttribute("aria-hidden");
      }
      if (wasOpenRef.current) {
        const trigger = returnFocusRef?.current;
        if (trigger && trigger.isConnected) {
          trigger.focus();
          requestAnimationFrame(() => {
            if (trigger.isConnected && document.activeElement !== trigger) {
              trigger.focus();
            }
          });
        }
      }
    }
    wasOpenRef.current = open;

    return () => {
      document.body.classList.remove("cz-drawer-locked");
      if (target) {
        if ("inert" in target) target.inert = false;
        target.removeAttribute("aria-hidden");
      }
    };
  }, [open, inertTargetId, initialFocusRef, returnFocusRef]);

  useEffect(() => {
    if (!open) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
        return;
      }
      if (event.key !== "Tab" || !panelRef.current) return;
      const items = Array.from(
        panelRef.current.querySelectorAll<HTMLElement>(FOCUSABLE_SELECTOR),
      ).filter((el) => el.offsetParent !== null || el === document.activeElement);
      if (items.length === 0) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    const handleResize = () => {
      if (window.innerWidth >= autoCloseMinWidthPx) {
        onClose();
      }
    };

    const vv = typeof window !== "undefined" ? window.visualViewport : null;
    const handleViewportChange = () => {
      const active = document.activeElement;
      if (active instanceof HTMLElement && panelRef.current?.contains(active)) {
        active.scrollIntoView({ block: "nearest", inline: "nearest" });
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    window.addEventListener("resize", handleResize);
    vv?.addEventListener("resize", handleViewportChange);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("resize", handleResize);
      vv?.removeEventListener("resize", handleViewportChange);
    };
  }, [open, panelRef, autoCloseMinWidthPx, onClose]);
}
