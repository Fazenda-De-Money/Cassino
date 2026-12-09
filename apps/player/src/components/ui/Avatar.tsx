"use client";

import { User } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/cn";

export type AvatarStyle = "initials" | "emerald" | "gold";
export type AvatarSize = "sm" | "md" | "lg";

const SIZE_CLASSES: Record<AvatarSize, string> = {
  sm: "h-8 w-8 text-xs",
  md: "h-11 w-11 text-sm",
  lg: "h-16 w-16 text-lg",
};

const ICON_SIZES: Record<AvatarSize, string> = {
  sm: "h-4 w-4",
  md: "h-5 w-5",
  lg: "h-7 w-7",
};

const STYLE_CLASSES: Record<AvatarStyle, string> = {
  initials:
    "bg-gradient-to-br from-[#16b364] to-[#0c7c43] text-[#07190f] border border-[#16b364]/40",
  emerald:
    "bg-[var(--surface)] text-[var(--primary)] border-2 border-[var(--primary)]",
  gold: "bg-[#222532] text-[#e5b54d] border-2 border-[#e5b54d]/75",
};

/** Extrai iniciais de modo seguro mesmo diante de nome ausente ou inválido (nunca lança em undefined/null). */
export function extractInitials(name?: string | null): string {
  if (typeof name !== "string") return "";
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0] ?? ""}${parts[parts.length - 1][0] ?? ""}`.toUpperCase();
}

export interface AvatarProps {
  name?: string | null;
  src?: string | null;
  loading?: boolean;
  expired?: boolean;
  size?: AvatarSize;
  variant?: AvatarStyle;
  className?: string;
}

/** Avatar defensivo local por imagem, iniciais ou brasão geométrico sem inventar identidade. */
export function Avatar({
  name,
  src,
  loading = false,
  expired = false,
  size = "md",
  variant = "initials",
  className,
}: AvatarProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const [lastSrc, setLastSrc] = useState(src);
  if (src !== lastSrc) {
    setLastSrc(src);
    setImgFailed(false);
  }

  const safeSrc = !expired && !loading && typeof src === "string" && src.trim().length > 0 && !imgFailed ? src.trim() : null;
  const initials = !expired && !loading ? extractInitials(name) : "";
  const statusAttr = loading ? "loading" : expired ? "expired" : initials ? "ready" : "fallback";

  return (
    <span
      aria-hidden="true"
      data-avatar-variant={variant}
      data-avatar-state={statusAttr}
      className={cn(
        "relative inline-grid shrink-0 select-none place-items-center overflow-hidden rounded-full font-bold tracking-tight shadow-[var(--elev-1)]",
        loading && "animate-pulse bg-[var(--muted)] text-transparent border border-[var(--border)]",
        !loading && (expired ? "bg-[var(--muted)] text-[var(--muted-foreground)] border border-[var(--border)]" : STYLE_CLASSES[variant]),
        SIZE_CLASSES[size],
        className,
      )}
    >
      {loading ? null : safeSrc ? (
        <img
          src={safeSrc}
          alt=""
          className="h-full w-full object-cover"
          onError={() => setImgFailed(true)}
        />
      ) : initials ? (
        variant === "emerald" ? (
          `◆ ${initials[0]}`
        ) : (
          initials
        )
      ) : (
        <User className={ICON_SIZES[size]} strokeWidth={1.75} />
      )}
    </span>
  );
}
