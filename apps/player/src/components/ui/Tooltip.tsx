"use client";

import { useId, useState, type ReactNode } from "react";
import { HelpCircle } from "lucide-react";

export function Tooltip({ label, content, children }: { label: string; content: string; children?: ReactNode }) {
  const [open, setOpen] = useState(false);
  const tipId = useId();

  return (
    <span
      className="relative inline-flex items-center"
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
    >
      <button
        type="button"
        aria-label={label}
        aria-describedby={open ? tipId : undefined}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === "Escape") setOpen(false);
        }}
        className="inline-flex min-h-11 min-w-11 items-center justify-center gap-1 rounded-md px-3 text-xs text-[var(--muted-foreground)] hover:bg-[var(--muted)] hover:text-[var(--foreground)]"
      >
        {children ?? <HelpCircle aria-hidden="true" className="h-4 w-4" />}
      </button>
      {open ? (
        <span
          id={tipId}
          role="tooltip"
          className="absolute bottom-full left-1/2 z-40 mb-2 w-64 -translate-x-1/2 rounded-md border border-[var(--border)] bg-[var(--popover)] p-3 text-xs text-[var(--foreground)] shadow-[var(--elev-1)]"
        >
          {content}
        </span>
      ) : null}
    </span>
  );
}
