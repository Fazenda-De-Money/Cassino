import type { ButtonHTMLAttributes, ReactNode, Ref } from "react";
import { cn } from "@/lib/cn";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "destructive";

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  ref?: Ref<HTMLButtonElement>;
  variant?: ButtonVariant;
  loading?: boolean;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    "bg-[var(--primary)] text-[var(--primary-foreground)] border border-transparent hover:bg-[var(--primary-hover)] active:scale-[0.98] motion-reduce:active:scale-100",
  secondary:
    "bg-[var(--muted)] text-[var(--foreground)] border border-[var(--border)] hover:border-[var(--primary)] hover:bg-[var(--card)] active:scale-[0.98] motion-reduce:active:scale-100",
  ghost:
    "bg-transparent text-[var(--foreground)] border border-transparent hover:bg-[var(--muted)] active:scale-[0.98] motion-reduce:active:scale-100",
  destructive:
    "bg-[var(--destructive)] text-[var(--destructive-foreground)] border border-transparent hover:opacity-90 active:scale-[0.98] motion-reduce:active:scale-100",
};

/** Accessible button with mandatory >=44px hit area and visible focus ring. */
export function Button({
  ref,
  variant = "primary",
  loading = false,
  disabled,
  className,
  type = "button",
  children,
  ...rest
}: ButtonProps) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        "inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-semibold transition-colors duration-150 ease-out disabled:cursor-not-allowed disabled:opacity-50",
        VARIANT_CLASSES[variant],
        className,
      )}
      {...rest}
    >
      {loading ? <span aria-hidden="true" className="inline-block h-3.5 w-3.5 rounded-full border-2 border-current border-t-transparent animate-spin motion-reduce:animate-none" /> : null}
      <span className="inline-flex items-center justify-center gap-2">{children}</span>
    </button>
  );
}
