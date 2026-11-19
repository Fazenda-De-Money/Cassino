import Link from "next/link";
import type { InformativeBannerProps } from "@/components/layout/shell-contracts";
import { cn } from "@/lib/cn";

/** Banner informativo estático CORE_ZERO (sem marcas de terceiros, sem RNG e sem fetch). */
export function InformativeBanner({
  heading = "Laboratório Experimental de Transparência Probabilística",
  description = "Todas as contas são sintéticas, todos os saldos utilizam créditos virtuais fictícios FCRED sem valor financeiro e nenhum serviço está exposto fora de 127.0.0.1.",
  badgeText = "EXPERIMENTO FCRED · LOOPBACK 127.0.0.1 · SEM DINHEIRO REAL",
  className,
}: InformativeBannerProps) {
  return (
    <section
      aria-labelledby="informative-banner-heading"
      data-shell-banner="informative"
      className={cn(
        "grid items-center gap-4 rounded-lg border border-[var(--border)] bg-[var(--card)] p-4 shadow-[var(--elev-1)] lg:grid-cols-[minmax(0,1fr)_220px] min-[1180px]:grid-cols-[minmax(0,1fr)_250px] min-[1180px]:gap-6 min-[1180px]:p-5",
        className,
      )}
    >
      <div className="flex flex-col items-start gap-2.5">
        <span className="inline-flex items-center rounded-full border border-[var(--border)] bg-[var(--muted)] px-3 py-1 font-mono text-[11px] font-semibold tracking-wide text-[var(--foreground)]">
          {badgeText}
        </span>

        <h2
          id="informative-banner-heading"
          className="max-w-[58ch] text-lg font-semibold leading-snug text-[var(--foreground)] min-[1180px]:text-xl"
        >
          {heading}
        </h2>

        <p className="max-w-[65ch] text-sm text-[var(--muted-foreground)]">{description}</p>

        <div className="flex flex-wrap items-center gap-2 pt-0.5">
          <Link
            href="/catalog"
            className="inline-flex min-h-11 items-center rounded-md bg-[var(--primary)] px-4 py-2 text-sm font-semibold text-[var(--primary-foreground)] transition-opacity duration-150 hover:opacity-90"
          >
            Explorar modelos
          </Link>
          <Link
            href="/verification"
            className="inline-flex min-h-11 items-center rounded-md border border-[var(--border)] bg-[var(--muted)] px-4 py-2 text-sm font-semibold text-[var(--foreground)] transition-colors duration-150 hover:bg-[var(--popover)]"
          >
            Verificar Commit-Reveal
          </Link>
        </div>
      </div>

      <div
        aria-hidden="true"
        className="hidden items-center justify-end text-[var(--foreground)] lg:flex"
      >
        <svg
          viewBox="0 0 250 132"
          width="250"
          height="132"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="h-auto w-full max-w-[250px]"
        >
          <rect
            x="1"
            y="1"
            width="248"
            height="130"
            rx="8"
            fill="var(--surface)"
            stroke="var(--border)"
          />
          <line
            x1="18"
            y1="36"
            x2="232"
            y2="36"
            stroke="currentColor"
            strokeOpacity="0.14"
            strokeDasharray="4 4"
          />
          <line
            x1="18"
            y1="68"
            x2="232"
            y2="68"
            stroke="currentColor"
            strokeOpacity="0.14"
            strokeDasharray="4 4"
          />
          <line
            x1="18"
            y1="100"
            x2="232"
            y2="100"
            stroke="currentColor"
            strokeOpacity="0.14"
            strokeDasharray="4 4"
          />
          <line x1="72" y1="16" x2="72" y2="116" stroke="currentColor" strokeOpacity="0.12" />
          <line x1="128" y1="16" x2="128" y2="116" stroke="currentColor" strokeOpacity="0.12" />
          <line x1="184" y1="16" x2="184" y2="116" stroke="currentColor" strokeOpacity="0.12" />
          <path
            d="M22 102 C56 96, 82 64, 114 60 C148 56, 174 36, 228 28"
            stroke="var(--primary)"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
          <circle cx="114" cy="60" r="4.5" fill="var(--primary)" />
          <circle cx="184" cy="39" r="4" fill="var(--success)" />
          <text
            x="18"
            y="24"
            fill="currentColor"
            fillOpacity="0.72"
            fontSize="10"
            fontFamily="monospace"
          >
            SHELL 1120PX · FCRED
          </text>
        </svg>
      </div>
    </section>
  );
}
