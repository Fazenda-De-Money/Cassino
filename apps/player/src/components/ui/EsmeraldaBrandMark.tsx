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
      <img
        src="/brand/logo_simbolo.svg"
        alt=""
        width={34}
        height={34}
        className="h-[34px] w-[34px] shrink-0 object-contain"
      />
      {variant !== "symbol" ? (
        <>
          <span className="sr-only">Esmeralda Bet</span>
          <span aria-hidden="true" className="flex flex-col leading-none">
            <span className="text-[15px] font-extrabold tracking-[0.14em] text-[var(--foreground)]">
              ESMERALDA
            </span>
            <span className="mt-0.5 flex items-center gap-1.5">
              <span className="h-[1.5px] w-4 bg-gradient-to-r from-transparent to-[#d9b56a]" />
              <span className="text-[10px] font-bold tracking-[0.26em] text-[var(--accent-gold)]">
                BET
              </span>
              <span className="h-[1.5px] w-4 bg-gradient-to-l from-transparent to-[#d9b56a]" />
            </span>
            {subtitle && variant === "full" ? (
              <span className="mt-0.5 text-[10px] font-medium text-[var(--muted-foreground)]">{subtitle}</span>
            ) : null}
          </span>
        </>
      ) : null}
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
