import Link from "next/link";

const PROPOSALS = [
  {
    id: "emerald-entrance",
    title: "Proposta A · Portal Esmeralda Bet",
    subtitle: "Fiel ao Briefing · Anel Dourado · Cristais",
    summary: "Card de vidro esmeralda centralizado sobre o anel luminoso #D9B56A e cristais #10C27A.",
    href: "/auth-preview/emerald-entrance",
  },
  {
    id: "guardians",
    title: "Proposta B · The Guardians",
    subtitle: "Touro Obsidiana · Guardião Lynx · Lebre de Jade",
    summary: "Santuário de mármore com a tríade animada em camadas e painel em vidro esmeralda.",
    href: "/auth-preview/guardians",
  },
  {
    id: "emerald-motion",
    title: "Proposta C · Emerald Motion",
    subtitle: "Minimalismo Editorial · Seda & Vidro",
    summary: "Ondas escultóricas esmeralda com filetes dourados, alta legibilidade e serenidade visual.",
    href: "/auth-preview/emerald-motion",
  },
] as const;

export default function AuthPreviewHubPage() {
  return (
    <main className="min-h-screen bg-[#0b1411] px-4 py-10 text-[#f5f7f4] sm:px-6 lg:px-10">
      <div className="mx-auto max-w-5xl space-y-8">
        <header className="space-y-4 border-b border-[#203b31] pb-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <img
              src="/art/auth-18c/brand/esmeralda-bet-logo.webp"
              alt="Esmeralda Bet"
              width={240}
              height={72}
              className="h-12 w-auto object-contain"
            />
            <span className="rounded-full border border-[#d9b56a]/45 bg-[#0e1d17] px-3.5 py-1 text-xs font-semibold text-[#d9b56a]">
              Missão 18C · Briefing Oficial
            </span>
          </div>
          <h1 className="eb-heading-modern text-2xl font-bold tracking-tight sm:text-3xl">
            Propostas de Autenticação — Esmeralda Bet
          </h1>
          <p className="max-w-[65ch] text-sm leading-relaxed text-[#b7cfc3]">
            Três direções autorais executáveis com a logo oficial, endpoints reais do PAM e cadastro simplificado
            (Nome, Sobrenome e E-mail).
          </p>
        </header>

        <section className="grid gap-5 md:grid-cols-3">
          {PROPOSALS.map((p) => (
            <article key={p.id} className="eb-glass-card flex flex-col justify-between p-5">
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#10c27a]">{p.subtitle}</p>
                <h2 className="eb-heading-modern text-lg font-bold">{p.title}</h2>
                <p className="text-sm leading-relaxed text-[#b7cfc3]">{p.summary}</p>
              </div>
              <div className="mt-5 flex flex-col gap-2">
                <Link href={p.href} className="eb-pill-cta inline-flex items-center justify-center px-4 text-sm">
                  Abrir Login
                </Link>
                <Link
                  href={`${p.href}?mode=register`}
                  className="inline-flex min-h-11 items-center justify-center rounded-full border border-[#2a4a3d] bg-[#071611] px-4 text-xs font-semibold text-[#f5f7f4] hover:border-[#d9b56a]"
                >
                  Abrir Cadastro
                </Link>
              </div>
            </article>
          ))}
        </section>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[#203b31] pt-5 text-xs text-[#b7cfc3]">
          <span>Modo estático: adicione ?static=1 | Sessão expirada: ?reason=session_expired</span>
          <Link href="/login" className="inline-flex min-h-11 items-center font-semibold text-[#d9b56a] hover:underline">
            Voltar ao /login atual
          </Link>
        </footer>
      </div>
    </main>
  );
}
