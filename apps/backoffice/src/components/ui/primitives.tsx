import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";

export function Button({
  variant = "primary",
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "danger" | "ghost" }) {
  const styles = {
    primary: "bg-[var(--primary)] text-[var(--primary-foreground)] hover:opacity-90",
    secondary: "bg-[var(--muted)] text-[var(--foreground)] border hover:opacity-90",
    danger: "bg-[var(--destructive)] text-[var(--destructive-foreground)] hover:opacity-90",
    ghost: "bg-transparent text-[var(--foreground)] hover:bg-[var(--muted)]",
  }[variant];

  return (
    <button
      {...props}
      className={`inline-flex min-h-11 items-center justify-center gap-2 rounded-md px-4 py-2 text-sm font-medium transition-[opacity,transform] duration-150 ease-out active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-50 ${styles} ${className}`}
    />
  );
}

export function Input({ className = "", ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={`min-h-11 w-full rounded-md border bg-[var(--card)] px-3 py-2 text-base text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] ${className}`}
    />
  );
}

export function Select({ className = "", ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select
      {...props}
      className={`min-h-11 w-full rounded-md border bg-[var(--card)] px-3 py-2 text-base text-[var(--foreground)] ${className}`}
    />
  );
}

export function Textarea({ className = "", ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={`min-h-24 w-full rounded-md border bg-[var(--card)] px-3 py-2 text-base text-[var(--foreground)] placeholder:text-[var(--muted-foreground)] ${className}`}
    />
  );
}

export function Badge({
  tone = "neutral",
  children,
}: {
  tone?: "neutral" | "success" | "warning" | "danger" | "info";
  children: ReactNode;
}) {
  const cls = {
    neutral: "bg-[var(--muted)] text-[var(--foreground)]",
    success: "bg-[var(--muted)] text-[var(--success)] border",
    warning: "bg-[var(--muted)] text-[var(--warning)] border",
    danger: "bg-[var(--muted)] text-[var(--destructive-text,var(--destructive))] border",
    info: "bg-[var(--muted)] text-[var(--info)] border",
  }[tone];

  return (
    <span className={`inline-flex items-center rounded px-2 py-0.5 text-xs font-medium ${cls}`}>
      {children}
    </span>
  );
}

export function SectionPanel({
  title,
  subtitle,
  action,
  children,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="min-w-0 rounded-lg border bg-[var(--card)] p-4 sm:p-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3 border-b pb-3">
        <div>
          <h2 className="text-base font-semibold">{title}</h2>
          {subtitle ? <p className="mt-0.5 text-sm text-[var(--muted-foreground)]">{subtitle}</p> : null}
        </div>
        {action ? <div>{action}</div> : null}
      </div>
      {children}
    </section>
  );
}

export function KpiCard({
  label,
  value,
  hint,
}: {
  label: string;
  value: string | number;
  hint?: string;
}) {
  return (
    <div className="rounded-lg border bg-[var(--card)] p-4">
      <p className="text-xs font-medium text-[var(--muted-foreground)]">{label}</p>
      <p className="mt-1 font-mono text-2xl font-semibold tracking-tight tabular-nums">{value}</p>
      {hint ? <p className="mt-1 text-xs text-[var(--muted-foreground)]">{hint}</p> : null}
    </div>
  );
}

export function Skeleton({ className = "h-8 w-full" }: { className?: string }) {
  return <div aria-hidden="true" className={`animate-pulse rounded-md bg-[var(--muted)] ${className}`} />;
}

export function AlertBanner({
  kind = "info",
  title,
  detail,
}: {
  kind?: "info" | "warning" | "error";
  title: string;
  detail?: string;
}) {
  const toneText =
    kind === "error"
      ? "text-[var(--destructive-text,var(--destructive))]"
      : kind === "warning"
        ? "text-[var(--warning)]"
        : "text-[var(--info)]";
  return (
    <div role={kind === "error" ? "alert" : "status"} className="rounded-lg border bg-[var(--muted)] p-4">
      <p className={`text-sm font-semibold ${toneText}`}>{title}</p>
      {detail ? <p className="mt-1 text-sm text-[var(--foreground)]">{detail}</p> : null}
    </div>
  );
}
