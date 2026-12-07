import Link from "next/link";

const ADMIN_PROPOSALS = [
  {
    id: "emerald-entrance",
    title: "Proposta A · Admin Art Déco",
    subtitle: "Carvão #0B1411 · Dourado #D9B56A",
    href: "/auth-preview/emerald-entrance",
  },
  {
    id: "guardians",
    title: "Proposta B · Admin Sentinelas",
    subtitle: "Silhueta Contida · Custódia",
    href: "/auth-preview/guardians",
  },
  {
    id: "emerald-motion",
    title: "Proposta C · Admin Emerald Motion",
    subtitle: "Minimalismo Editorial (Indicada ao Admin)",
    href: "/auth-preview/emerald-motion",
  },
] as const;

export default function AdminAuthPreviewHubPage() {
  return (
    <main className="min-h-screen bg-[#0b1411] px-4 py-10 text-[#f5f7f4] sm:px-6 lg:px-10">
      <div className="mx-auto max-w-5xl space-y-8">
        <header className="space-y-4 border-b border-[#20352d] pb-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <img
              src="/art/auth-18c/brand/esmeralda-bet-logo.webp"
              alt="Esmeralda Bet"
              width={220}
              height={66}
              className="h-11 w-auto object-contain"
            />
            <span className="rounded-full border border-[#d9b56a]/40 bg-[#101c18] px-3 py-1 font-mono text-xs font-semibold text-[#d9b56a]">
              Console Administrativo · MFA
            </span>
          </div>
          <h1 className="adm18-display-heading text-3xl font-bold tracking-tight sm:text-4xl">
            Propostas de Autenticação — Backoffice
          </h1>
          <p className="max-w-[64ch] text-sm text-[#b4bcd0]">
            Versões administrativas da Esmeralda Bet com MFA obrigatório, cookies cz_admin_* isolados e zero aparência de
            jogo infantil.
          </p>
        </header>
        <section className="grid gap-5 md:grid-cols-3">
          {ADMIN_PROPOSALS.map((item) => (
            <article key={item.id} className="flex flex-col justify-between rounded-2xl border border-[#223930] bg-[#0e1915] p-5">
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#10c27a]">{item.subtitle}</p>
                <h2 className="adm18-display-heading text-xl font-bold">{item.title}</h2>
              </div>
              <Link
                href={item.href}
                className="adm18-cta-emerald mt-5 inline-flex min-h-11 items-center justify-center rounded-full px-4 text-sm font-bold"
              >
                Abrir proposta Admin
              </Link>
            </article>
          ))}
        </section>
      </div>
    </main>
  );
}
