import Link from "next/link";

const ADMIN_PROPOSALS = [
  {
    id: "emerald-entrance",
    title: "Proposta A · Portal Esmeralda",
    subtitle: "Anel Dourado #D9B56A · Cristais",
    href: "/auth-preview/emerald-entrance",
  },
  {
    id: "guardians",
    title: "Proposta B · Sentinelas",
    subtitle: "Santuário de Mármore · Custódia",
    href: "/auth-preview/guardians",
  },
  {
    id: "emerald-motion",
    title: "Proposta C · Emerald Motion",
    subtitle: "Seda Escultórica (Indicada ao Admin)",
    href: "/auth-preview/emerald-motion",
  },
] as const;

export default function AdminAuthPreviewHubPage() {
  return (
    <main className="min-h-screen bg-[#0b1411] px-4 py-10 text-[#f5f7f4] sm:px-6 lg:px-10">
      <div className="mx-auto max-w-5xl space-y-8">
        <header className="space-y-4 border-b border-[#203b31] pb-6">
          <div className="flex flex-wrap items-center justify-between gap-4">
            <img
              src="/art/auth-18c/brand/esmeralda-bet-logo.webp"
              alt="Esmeralda Bet"
              width={220}
              height={66}
              className="h-11 w-auto object-contain"
            />
            <span className="rounded-full border border-[#d9b56a]/45 bg-[#0e1d17] px-3.5 py-1 font-mono text-xs font-semibold text-[#d9b56a]">
              Console Administrativo · MFA
            </span>
          </div>
          <h1 className="adm18-heading-modern text-2xl font-bold tracking-tight sm:text-3xl">
            Propostas de Autenticação — Backoffice
          </h1>
          <p className="max-w-[64ch] text-sm text-[#b7cfc3]">
            Versões administrativas da Esmeralda Bet com MFA TOTP obrigatório, cookies cz_admin_* isolados e zero aparência infantil.
          </p>
        </header>
        <section className="grid gap-5 md:grid-cols-3">
          {ADMIN_PROPOSALS.map((item) => (
            <article key={item.id} className="adm18-glass-card flex flex-col justify-between p-5">
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#10c27a]">{item.subtitle}</p>
                <h2 className="adm18-heading-modern text-lg font-bold">{item.title}</h2>
              </div>
              <Link href={item.href} className="adm18-pill-cta mt-5 inline-flex items-center justify-center px-4 text-sm">
                Abrir proposta Admin
              </Link>
            </article>
          ))}
        </section>
      </div>
    </main>
  );
}
