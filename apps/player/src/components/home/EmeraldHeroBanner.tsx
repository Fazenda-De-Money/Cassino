import Link from "next/link";
import { ResponsiveContainer } from "@/components/layout/ResponsiveContainer";

/** Banner panorâmico Esmeralda Clássica fiel à Proposta A (arte original sem marcas de terceiros). */
export function EmeraldHeroBanner() {
  return (
    <section
      data-shell-banner="emerald-hero"
      aria-labelledby="emerald-hero-title"
      className="relative flex min-h-[276px] w-full items-center overflow-hidden bg-[#12141b] py-7 sm:py-8 min-[1280px]:min-h-[300px] min-[1400px]:min-h-[360px] min-[1700px]:min-h-[410px]"
    >
      <picture>
        <source
          type="image/avif"
          srcSet="/art/emerald/opt/hero-emerald-768.avif 768w, /art/emerald/opt/hero-emerald-1376.avif 1376w"
          sizes="100vw"
        />
        <source
          type="image/webp"
          srcSet="/art/emerald/opt/hero-emerald-768.webp 768w, /art/emerald/opt/hero-emerald-1376.webp 1376w"
          sizes="100vw"
        />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/art/emerald/hero-emerald.jpg"
          alt="Composição luminosa com roleta em latão e dado esmeralda"
          width={1376}
          height={768}
          loading="eager"
          fetchPriority="high"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover object-right"
        />
      </picture>
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[linear-gradient(90deg,var(--scrim-hero-start)_0%,var(--scrim-hero-mid)_50%,var(--scrim-hero-end)_100%)]"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-[#12141b]/75 via-[#12141b]/20 to-transparent sm:hidden"
      />

      <ResponsiveContainer className="relative z-[2]">
        <div className="flex max-w-[560px] flex-col items-start gap-3">
          <span className="inline-flex items-center rounded-full border border-[#e5b54d]/35 bg-[#12141b]/80 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.06em] text-[#e5b54d]">
            Laboratório Experimental · FCRED
          </span>
          <h1
            id="emerald-hero-title"
            className="text-3xl font-bold leading-[1.12] tracking-[-0.02em] text-[#f7f8fa] md:text-[36px] min-[1400px]:text-[40px]"
          >
            Simulações Clássicas em Alta Definição
          </h1>
          <p className="max-w-[48ch] text-[15px] leading-relaxed text-[#d6dceb] md:text-base">
            Explore quatro modelos probabilísticos interativos com transparência de resultados e créditos fictícios.
          </p>
          <div className="mt-1.5 flex flex-wrap gap-3">
            <Link
              href="#modelos"
              className="inline-flex min-h-[46px] items-center justify-center rounded-md bg-[#16b364] px-6 text-[15px] font-bold text-[#07190f] shadow-[0_6px_18px_-4px_rgba(22,179,100,0.45)] transition-colors duration-150 hover:bg-[#129a55]"
            >
              Explorar Simulações
            </Link>
            <Link
              href="/verification"
              className="inline-flex min-h-[46px] items-center justify-center rounded-md border border-white/25 bg-[#181a22]/85 px-6 text-[15px] font-bold text-[#f7f8fa] transition-colors duration-150 hover:border-[#16b364] hover:bg-[#181a22]/95"
            >
              Conhecer Regras
            </Link>
          </div>
        </div>
      </ResponsiveContainer>
    </section>
  );
}
