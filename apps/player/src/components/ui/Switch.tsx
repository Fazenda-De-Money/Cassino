"use client";

import { useId } from "react";
import { cn } from "@/lib/cn";

export interface SwitchProps {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (nextChecked: boolean) => void;
  disabled?: boolean;
  className?: string;
}

export function Switch({ label, description, checked, onChange, disabled = false, className }: SwitchProps) {
  const id = useId();
  const descId = useId();

  return (
    <div
      className={cn(
        "flex items-center justify-between gap-4 rounded-xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5",
        className,
      )}
    >
      <div className="min-w-0">
        <label htmlFor={id} className="block cursor-pointer text-sm font-semibold text-[var(--foreground)]">
          {label}
        </label>
        {description ? (
          <p id={descId} className="mt-0.5 text-xs text-[var(--muted-foreground)]">
            {description}
          </p>
        ) : null}
      </div>

      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        aria-describedby={description ? descId : undefined}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cn(
          "relative inline-flex min-h-11 min-w-[56px] shrink-0 items-center justify-center rounded-full px-1 transition-colors duration-[var(--motion-instant,120ms)] disabled:cursor-not-allowed disabled:opacity-50",
        )}
      >
        <span
          aria-hidden="true"
          className={cn(
            "relative inline-flex h-7 w-12 items-center rounded-full border transition-colors duration-[var(--motion-instant,120ms)]",
            checked
              ? "border-[var(--primary)] bg-[var(--primary)]"
              : "border-[var(--border)] bg-[var(--popover)]",
          )}
        >
          <span
            className={cn(
              "inline-block h-5 w-5 rounded-full bg-[#f5f7f4] shadow transition-transform duration-[var(--motion-micro,180ms)] ease-[var(--motion-ease,ease-out)]",
              checked ? "translate-x-6" : "translate-x-0.5",
            )}
          />
        </span>
      </button>
    </div>
  );
}
