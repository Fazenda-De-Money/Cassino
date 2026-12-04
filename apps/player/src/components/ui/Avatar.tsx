import { cn } from "@/lib/cn";

export type AvatarStyle = "initials" | "emerald" | "gold";
export type AvatarSize = "sm" | "md" | "lg";

const SIZE_CLASSES: Record<AvatarSize, string> = {
  sm: "h-8 w-8 text-xs",
  md: "h-11 w-11 text-sm",
  lg: "h-16 w-16 text-lg",
};

const STYLE_CLASSES: Record<AvatarStyle, string> = {
  initials:
    "bg-gradient-to-br from-[#16b364] to-[#0c7c43] text-[#07190f] border border-[#16b364]/40",
  emerald:
    "bg-[var(--surface)] text-[var(--primary)] border-2 border-[var(--primary)]",
  gold: "bg-[#222532] text-[#e5b54d] border-2 border-[#e5b54d]/75",
};

export function extractInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "CZ";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

export interface AvatarProps {
  name: string;
  size?: AvatarSize;
  variant?: AvatarStyle;
  className?: string;
}

/** Avatar sintético local por iniciais ou brasão geométrico sem ativos externos. */
export function Avatar({
  name,
  size = "md",
  variant = "initials",
  className,
}: AvatarProps) {
  const initials = extractInitials(name);

  return (
    <span
      aria-hidden="true"
      data-avatar-variant={variant}
      className={cn(
        "inline-grid shrink-0 select-none place-items-center rounded-full font-bold tracking-tight shadow-[var(--elev-1)]",
        SIZE_CLASSES[size],
        STYLE_CLASSES[variant],
        className,
      )}
    >
      {variant === "emerald" ? `◆ ${initials[0] ?? "C"}` : initials}
    </span>
  );
}
