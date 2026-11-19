import Link from "next/link";
import { ResponsiveContainer } from "@/components/layout/ResponsiveContainer";

/** Banner panorâmico Esmeralda Clássica fiel à Proposta A (arte original sem marcas de terceiros). */
export function EmeraldHeroBanner() {
  return (
    <section
      data-shell-banner="emerald-hero"
      aria-labelledby="emerald-hero-title"
      className="relative flex h-[280px] w-full items-center overflow-hidden bg-[#12141b] min-[1280px]:h-[300px] min-[1400px]:h-[360px] min-[1700px]:h-[420px]"
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src="/art/emerald/hero-emerald.jpg"
        alt="Composição luminosa com roleta em latão e dado esmeralda"
        className="absolute inset-0 h-full w-full object-cover object-right"
      />
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-[linear-gradient(90deg,rgba(24,26,34,0.94)_0%,rgba(24,26,34,0.72)_48%,rgba(24,26,34,0.12)_100%)]"
      />

      <ResponsiveContainer className="relative z-[2]">
        <div className="flex max-w-[560px] flex-col items-start gap-3.5">
          <h1
            id="emerald-hero-title"
            className="text-3xl font-bold leading-[1.12] tracking-[-0.02em] text-[#f7f8fa] md:text-[36px] min-[1400px]:text-[40px]"
          >
            Simulações Clássicas em Alta Definição
          </h1>
          <p className="max-w-[48ch] text-[15px] text-[#d6dceb] md:text-base">
            Explore quatro modelos probabilísticos interativos com transparência de resultados e créditos fictícios.
          </p>
          <div className="mt-1 flex flex-wrap gap-3">
            <Link
              href="#modelos"
              className="inline-flex min-h-[46px] items-center justify-center rounded-md bg-[#16b364] px-6 text-[15px] font-bold text-[#07190f] transition-colors duration-150 hover:bg-[#129a55]"
            >
              Explorar Simulações
            </Link>
            <Link
              href="/verification"
              className="inline-flex min-h-[46px] items-center justify-center rounded-md border border-white/25 bg-[#181a22]/80 px-6 text-[15px] font-bold text-[#f7f8fa] transition-colors duration-150 hover:bg-[#181a22]/95"
            >
              Conhecer Regras
            </Link>
          </div>
        </div>
      </ResponsiveContainer>

      <div
        aria-hidden="true"
        className="absolute bottom-4 left-1/2 z-[2] flex -translate-x-1/2 gap-2"
      >
        <span className="h-2 w-[22px] rounded-full bg-[#16b364]" />
        <span className="h-2 w-2 rounded-full bg-white/35" />
        <span className="h-2 w-2 rounded-full bg-white/35" />
      </div>
    </section>
  );
}
