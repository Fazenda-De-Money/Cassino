import Link from "next/link";

/**
 * Banner responsivo Esmeralda Clássica com imagem oficial desktop (/art/emerald/hero-emerald.jpg),
 * scrim adaptativo (vertical em mobile, horizontal em >=768px) e compactação em paisagem curta.
 */
export function EmeraldMobileHero() {
  return (
    <section
      data-shell-banner="emerald-hero-mobile"
      aria-labelledby="emerald-hero-title"
      className="relative flex min-h-[248px] w-full items-end overflow-hidden bg-[#12141b] md:min-h-[300px] md:items-center min-[1280px]:min-h-[340px]"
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
          className="absolute inset-0 h-full w-full object-cover object-[76%_center] md:object-right"
        />
      </picture>
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[linear-gradient(180deg,rgba(24,26,34,0.16)_0%,rgba(24,26,34,0.78)_54%,rgba(24,26,34,0.96)_100%)] md:bg-[linear-gradient(90deg,rgba(24,26,34,0.95)_0%,rgba(24,26,34,0.74)_50%,rgba(24,26,34,0.14)_100%)]"
      />

      <div className="cz-px-safe cz-short-landscape-compact relative z-[2] mx-auto w-full max-w-[1120px] pb-11 pt-7 md:py-9">
        <div className="flex max-w-[540px] flex-col items-start gap-2.5 md:gap-3.5">
          <h1
            id="emerald-hero-title"
            className="text-[26px] font-bold leading-[1.12] tracking-[-0.02em] text-[#f7f8fa] sm:text-[30px] md:text-[36px] min-[1280px]:text-[40px]"
          >
            Simulações Clássicas em Alta Definição
          </h1>
          <p className="max-w-[46ch] text-sm text-[#dbe2ef] md:text-base">
            Explore quatro modelos probabilísticos interativos com transparência de resultados e créditos fictícios.
          </p>
          <div className="mt-1 flex flex-wrap gap-2.5 md:gap-3">
            <Link
              href="#modelos"
              className="cz-touch-control inline-flex min-h-12 items-center justify-center rounded-md bg-[#16b364] px-5 text-sm font-bold text-[#07190f] transition-colors duration-150 hover:bg-[#129a55] active:scale-[0.97] md:px-6 md:text-[15px]"
            >
              Explorar Simulações
            </Link>
            <Link
              href="#categorias"
              className="cz-touch-control inline-flex min-h-12 items-center justify-center rounded-md border border-white/25 bg-[#181a22]/85 px-5 text-sm font-bold text-[#f7f8fa] transition-colors duration-150 hover:bg-[#181a22]/95 active:scale-[0.97] md:px-6 md:text-[15px]"
            >
              Conhecer Regras
            </Link>
          </div>
        </div>
      </div>

      <div
        aria-hidden="true"
        className="cz-short-landscape-hide absolute bottom-3.5 left-1/2 z-[2] flex -translate-x-1/2 gap-2"
      >
        <span className="h-2 w-[22px] rounded-full bg-[#16b364]" />
        <span className="h-2 w-2 rounded-full bg-white/35" />
        <span className="h-2 w-2 rounded-full bg-white/35" />
      </div>
    </section>
  );
}
