import type { ReactNode } from "react";
import { cn } from "@/lib/cn";

export type BadgeTone = "neutral" | "primary" | "success" | "warning" | "danger";

const TONE_CLASSES: Record<BadgeTone, string> = {
  neutral: "border-[var(--border)] bg-[var(--muted)] text-[var(--foreground)]",
  primary: "border-[var(--primary)]/40 bg-[var(--primary)]/15 text-[var(--foreground)]",
  success: "border-[var(--success)]/45 bg-[var(--success)]/15 text-[var(--foreground)]",
  warning: "border-[var(--warning)]/45 bg-[var(--warning)]/15 text-[var(--foreground)]",
  danger: "border-[var(--destructive)]/50 bg-[var(--destructive)]/15 text-[var(--foreground)]",
};

export function Badge({
  tone = "neutral",
  className,
  children,
}: {
  tone?: BadgeTone;
  className?: string;
  children: ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold leading-none",
        TONE_CLASSES[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
