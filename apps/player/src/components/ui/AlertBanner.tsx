import { AlertTriangle, CheckCircle2, Info } from "lucide-react";
import { cn } from "@/lib/cn";

export type BannerKind = "info" | "success" | "warning" | "error";

const STYLES: Record<BannerKind, string> = {
  info: "border-[var(--primary)]/40 bg-[color-mix(in_srgb,var(--primary)_10%,var(--card))] text-[var(--foreground)]",
  success: "border-[var(--success)]/45 bg-[color-mix(in_srgb,var(--success)_10%,var(--card))] text-[var(--foreground)]",
  warning: "border-[var(--warning)]/45 bg-[color-mix(in_srgb,var(--warning)_10%,var(--card))] text-[var(--foreground)]",
  error: "border-[var(--destructive)]/50 bg-[color-mix(in_srgb,var(--destructive)_12%,var(--card))] text-[var(--foreground)]",
};

export function AlertBanner({
  kind = "info",
  title,
  detail,
  className,
}: {
  kind?: BannerKind;
  title: string;
  detail?: string;
  className?: string;
}) {
  const Icon = kind === "success" ? CheckCircle2 : kind === "warning" || kind === "error" ? AlertTriangle : Info;
  return (
    <div
      role={kind === "error" ? "alert" : "status"}
      className={cn("flex items-start gap-3 rounded-lg border p-4 text-sm", STYLES[kind], className)}
    >
      <Icon aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">{title}</p>
        {detail ? <p className="mt-1 text-xs text-[var(--muted-foreground)]">{detail}</p> : null}
      </div>
    </div>
  );
}
