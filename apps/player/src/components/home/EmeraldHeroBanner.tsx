import Link from "next/link";

export function EmeraldHeroBanner() {
  return (
    <section
      data-shell-banner="emerald-hero"
      aria-labelledby="emerald-hero-title"
      className="relative flex min-h-[210px] w-full items-center overflow-hidden rounded-[12px] border border-[var(--border)] bg-[#0b1411] md:min-h-[272px] md:rounded-[16px] lg:min-h-[320px] xl:min-h-[336px]"
    >
      <picture>
        <source
          media="(min-width: 768px)"
          type="image/webp"
          srcSet="/art/editorial/home/hero-desktop-1280.webp 1280w, /art/editorial/home/hero-desktop-2560.webp 2560w"
          sizes="(max-width: 1280px) 100vw, 1280px"
        />
        <source
          type="image/webp"
          srcSet="/art/editorial/home/hero-mobile-390.webp 390w, /art/editorial/home/hero-mobile-768.webp 768w, /art/editorial/home/hero-mobile-1080.webp 1080w"
          sizes="100vw"
        />
        <img
          src="/art/editorial/home/hero-desktop-1280.webp"
          alt="Trio dos Guardiões Esmeralda Bet no santuário dourado"
          width={1280}
          height={540}
          loading="eager"
          fetchPriority="high"
          decoding="async"
          className="absolute inset-0 h-full w-full object-cover object-[76%_24%] md:object-[50%_18%]"
        />
      </picture>

      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[linear-gradient(90deg,rgba(11,20,17,0.95)_0%,rgba(11,20,17,0.84)_42%,rgba(11,20,17,0.28)_72%,rgba(11,20,17,0.04)_100%)]"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-t from-[#0b1411]/75 via-transparent to-transparent md:hidden"
      />

      <div className="relative z-[2] max-w-[490px] px-5 py-6 sm:px-8 md:px-10">
        <h1
          id="emerald-hero-title"
          className="font-[var(--font-display)] text-[26px] font-bold leading-[1.08] tracking-[-0.02em] text-[#f5f7f4] sm:text-[36px] lg:text-[42px] xl:text-[44px]"
        >
          Bem-vindo à Esmeralda Bet
        </h1>
        <p className="mt-2.5 max-w-[40ch] text-xs leading-relaxed text-[#b8c9c0] sm:text-[15px]">
          Explore a biblioteca de demonstrações em ambiente privado.
        </p>

        <div className="mt-4 flex flex-wrap items-center gap-3 sm:mt-5">
          <Link
            href="/catalog"
            className="inline-flex min-h-11 items-center justify-center rounded-xl bg-[var(--primary)] px-5 text-sm font-bold text-[#0b1411] transition-colors duration-150 hover:bg-[var(--primary-hover)]"
          >
            Explorar jogos
          </Link>
          <span
            data-testid="homologation-badge"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#d9b56a] sm:text-[13px]"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[#d9b56a]" aria-hidden="true" />
            Homologação • sem dinheiro real · FCRED
          </span>
        </div>
      </div>
    </section>
  );
}
