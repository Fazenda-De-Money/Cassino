import Link from "next/link";

const ADMIN_PROPOSALS = [
  {
    id: "emerald-entrance",
    title: "Proposta A · Admin Art Déco",
    subtitle: "Mármore Negro · Latão Escovado",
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
    <main className="min-h-screen bg-[#080c0b] px-4 py-10 text-[#f7f8fa] sm:px-6 lg:px-10">
      <div className="mx-auto max-w-5xl space-y-8">
        <header className="space-y-2 border-b border-[#25322d] pb-6">
          <p className="font-mono text-xs font-semibold text-[#c9a66b]">CORE_ZERO · Console Administrativo · Missão 18C</p>
          <h1 className="adm18-display-heading text-3xl font-bold tracking-tight sm:text-4xl">
            Propostas de Autenticação — Backoffice
          </h1>
          <p className="max-w-[64ch] text-sm text-[#b4bcd0]">
            Versões administrativas com MFA obrigatório, cookies cz_admin_* isolados e zero aparência de jogo.
          </p>
        </header>
        <section className="grid gap-5 md:grid-cols-3">
          {ADMIN_PROPOSALS.map((item) => (
            <article key={item.id} className="flex flex-col justify-between rounded-2xl border border-[#2a3933] bg-[#101715] p-5">
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#16b364]">{item.subtitle}</p>
                <h2 className="adm18-display-heading text-xl font-bold">{item.title}</h2>
              </div>
              <Link
                href={item.href}
                className="mt-5 inline-flex min-h-11 items-center justify-center rounded-md bg-[#16b364] px-4 text-sm font-bold text-[#07190f] hover:bg-[#129a55]"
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
