import Link from "next/link";

const PROPOSALS = [
  {
    id: "emerald-entrance",
    title: "Proposta A · Portal Esmeralda Bet",
    subtitle: "Fiel ao Briefing · Anel Dourado · Cristais",
    summary: "Card centralizado com logo oficial, anel luminoso #D9B56A e CTA pílula #10C27A.",
    href: "/auth-preview/emerald-entrance",
  },
  {
    id: "guardians",
    title: "Proposta B · The Guardians",
    subtitle: "Touro Obsidiana · Guardião Lynx · Lebre de Jade",
    summary: "Tríade autoral animada em camadas (respiração, piscada, tecidos e parallax).",
    href: "/auth-preview/guardians",
  },
  {
    id: "emerald-motion",
    title: "Proposta C · Emerald Motion",
    subtitle: "Minimalismo Editorial · Vidro Esverdeado · Fitas",
    summary: "Lâmina única translúcida, tipografia editorial e ondas de tecido em movimento lento.",
    href: "/auth-preview/emerald-motion",
  },
] as const;

export default function AuthPreviewHubPage() {
  return (
    <main className="min-h-screen bg-[#0b1411] px-4 py-10 text-[#f5f7f4] sm:px-6 lg:px-10">
      <div className="mx-auto max-w-5xl space-y-8">
        <header className="space-y-4 border-b border-[#20352d] pb-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <img
              src="/art/auth-18c/brand/esmeralda-bet-logo.webp"
              alt="Esmeralda Bet"
              width={240}
              height={72}
              className="h-12 w-auto object-contain"
            />
            <span className="rounded-full border border-[#d9b56a]/40 bg-[#101c18] px-3 py-1 text-xs font-semibold text-[#d9b56a]">
              Missão 18C · Briefing Oficial
            </span>
          </div>
          <h1 className="auth18-display-heading text-3xl font-bold tracking-tight sm:text-4xl">
            Propostas de Autenticação — Esmeralda Bet
          </h1>
          <p className="max-w-[65ch] text-sm leading-relaxed text-[#b4bcd0]">
            Três direções autorais executáveis com a logo oficial, endpoints reais do PAM, cadastro simplificado (Nome,
            Sobrenome e E-mail) e login canônico preservado em /login.
          </p>
        </header>

        <section className="grid gap-5 md:grid-cols-3">
          {PROPOSALS.map((p) => (
            <article
              key={p.id}
              className="flex flex-col justify-between rounded-2xl border border-[#223930] bg-[#0e1915] p-5"
            >
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#10c27a]">{p.subtitle}</p>
                <h2 className="auth18-display-heading text-xl font-bold">{p.title}</h2>
                <p className="text-sm leading-relaxed text-[#b4bcd0]">{p.summary}</p>
              </div>
              <div className="mt-5 flex flex-col gap-2">
                <Link
                  href={p.href}
                  className="auth18-cta-emerald inline-flex min-h-11 items-center justify-center rounded-full px-4 text-sm font-bold"
                >
                  Abrir proposta (Login)
                </Link>
                <Link
                  href={`${p.href}?mode=register`}
                  className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#284238] bg-[#0b1411] px-4 text-xs font-semibold text-[#f5f7f4] hover:border-[#d9b56a]"
                >
                  Testar cadastro simplificado
                </Link>
              </div>
            </article>
          ))}
        </section>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[#20352d] pt-5 text-xs text-[#b4bcd0]">
          <span>Modo estático de acessibilidade: adicione ?static=1 a qualquer proposta.</span>
          <Link href="/login" className="inline-flex min-h-11 items-center font-semibold text-[#f5f7f4] hover:text-[#10c27a]">
            Voltar ao /login canônico
          </Link>
        </footer>
      </div>
    </main>
  );
}
