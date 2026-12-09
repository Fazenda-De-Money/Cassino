import Link from "next/link";
import { cn } from "@/lib/cn";

export interface EsmeraldaBrandMarkProps {
  variant?: "full" | "compact" | "symbol";
  href?: string;
  className?: string;
  subtitle?: string;
}

/** Marca oficial Esmeralda Bet usando os assets vetoriais aprovados. */
export function EsmeraldaBrandMark({
  variant = "full",
  href,
  className,
  subtitle,
}: EsmeraldaBrandMarkProps) {
  const inner = (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      {variant === "symbol" ? (
        <img
          src="/brand/esmeralda-simbolo.webp"
          alt=""
          width={34}
          height={34}
          className="h-[34px] w-[34px] shrink-0 object-contain"
        />
      ) : (
        <span className="flex flex-col leading-none">
          <img
            src="/brand/esmeralda-logo.webp"
            alt="Esmeralda Bet"
            width={124}
            height={41}
            className="h-[41px] w-auto shrink-0 object-contain"
          />
          {subtitle && variant === "full" ? (
            <span className="mt-1 text-[10px] font-medium text-[var(--muted-foreground)]">{subtitle}</span>
          ) : null}
        </span>
      )}
    </span>
  );

  if (!href) return inner;
  return (
    <Link
      href={href}
      aria-label={variant === "symbol" ? "Esmeralda Bet — Início" : undefined}
      className="inline-flex min-h-11 min-w-11 shrink-0 items-center rounded-md pr-1.5 transition-opacity duration-150 hover:opacity-90"
    >
      {inner}
    </Link>
  );
}
