import Link from "next/link";
import { ResponsiveContainer } from "@/components/layout/ResponsiveContainer";

export function EmeraldHeroBanner() {
  return (
    <section
      data-shell-banner="emerald-hero"
      aria-labelledby="emerald-hero-title"
      className="relative flex min-h-[210px] w-full items-center overflow-hidden bg-[#0b1411] py-4 sm:min-h-[270px] sm:py-8 min-[1280px]:min-h-[304px]"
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
          alt="Composição Esmeralda Bet com detalhes dourados"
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
        className="absolute inset-0 bg-[linear-gradient(90deg,var(--scrim-hero-start)_0%,var(--scrim-hero-mid)_54%,var(--scrim-hero-end)_100%)]"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-[#0b1411]/80 via-[#0b1411]/20 to-transparent sm:hidden"
      />

      <ResponsiveContainer className="relative z-[2]">
        <div className="flex max-w-[560px] flex-col items-start gap-2.5 sm:gap-3.5">
          <h1
            id="emerald-hero-title"
            className="text-2xl font-bold leading-[1.12] tracking-[-0.02em] text-[#f5f7f4] sm:text-3xl md:text-[36px]"
          >
            Esmeralda Bet · Jogos e Experiências
          </h1>
          <p className="max-w-[48ch] text-xs leading-snug text-[#d6e2dc] sm:text-[15px] sm:leading-relaxed">
            Explore slots temáticos e clássicos de mesa em ambiente de homologação com créditos
            demonstrativos FCRED, sem apostas em dinheiro real.
          </p>
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <Link
              href="/catalog"
              className="inline-flex min-h-11 items-center justify-center rounded-full bg-[var(--primary)] px-6 text-sm font-bold text-[#07190f] shadow-[0_6px_18px_-4px_rgba(16,194,122,0.45)] transition-opacity duration-150 hover:opacity-90 sm:min-h-[46px] sm:text-[15px]"
            >
              Explorar Jogos
            </Link>
            <Link
              href="#jogos"
              className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#d9b56a]/50 bg-[#0b1411]/70 px-5 text-sm font-semibold text-[#f5f7f4] transition-colors duration-150 hover:border-[#d9b56a] sm:min-h-[46px]"
            >
              Destaques
            </Link>
          </div>
        </div>
      </ResponsiveContainer>
    </section>
  );
}
