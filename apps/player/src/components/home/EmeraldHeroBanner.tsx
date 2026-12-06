import Link from "next/link";
import { ResponsiveContainer } from "@/components/layout/ResponsiveContainer";

/** Banner compacto Esmeralda Clássica fiel à Proposta A (arte original sem marcas de terceiros). */
export function EmeraldHeroBanner() {
  return (
    <section
      data-shell-banner="emerald-hero"
      aria-labelledby="emerald-hero-title"
      className="relative flex min-h-[196px] w-full items-center overflow-hidden bg-[#12141b] py-3.5 sm:min-h-[264px] sm:py-7 min-[1280px]:min-h-[296px]"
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
        className="absolute inset-0 bg-[linear-gradient(90deg,var(--scrim-hero-start)_0%,var(--scrim-hero-mid)_52%,var(--scrim-hero-end)_100%)]"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-[#12141b]/75 via-[#12141b]/20 to-transparent sm:hidden"
      />

      <ResponsiveContainer className="relative z-[2]">
        <div className="flex max-w-[520px] flex-col items-start gap-2 sm:gap-3">
          <h1
            id="emerald-hero-title"
            className="text-2xl font-bold leading-[1.12] tracking-[-0.02em] text-[#f7f8fa] sm:text-3xl md:text-[34px]"
          >
            Simulações Interativas
          </h1>
          <p className="max-w-[44ch] text-xs leading-snug text-[#d6dceb] sm:text-[15px] sm:leading-relaxed">
            Quatro modelos clássicos com resultados transparentes e créditos fictícios.
          </p>
          <div className="pt-1">
            <Link
              href="#modelos"
              className="inline-flex min-h-11 items-center justify-center rounded-md bg-[#16b364] px-5 text-sm font-bold text-[#07190f] shadow-[0_6px_18px_-4px_rgba(22,179,100,0.45)] transition-colors duration-150 hover:bg-[#129a55] sm:min-h-[46px] sm:px-6 sm:text-[15px]"
            >
              Explorar Simulações
            </Link>
          </div>
        </div>
      </ResponsiveContainer>
    </section>
  );
}
