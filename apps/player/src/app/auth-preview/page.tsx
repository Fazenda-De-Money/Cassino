import Link from "next/link";

const PROPOSALS = [
  {
    id: "emerald-entrance",
    title: "Proposta A · The Emerald Entrance",
    subtitle: "Art Déco · Mármore Negro · Latão Escovado",
    summary: "Pórtico geométrico simétrico com varredura metálica sutil e leitura imediata.",
    href: "/auth-preview/emerald-entrance",
  },
  {
    id: "guardians",
    title: "Proposta B · The Guardians",
    subtitle: "Touro Obsidiana · Guardião Lynx · Lebre de Jade",
    summary: "Tríade autoral animada em camadas (respiração, piscada, tecidos e parallax suave).",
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
    <main className="min-h-screen bg-[#080c0b] px-4 py-10 text-[#f7f8fa] sm:px-6 lg:px-10">
      <div className="mx-auto max-w-5xl space-y-8">
        <header className="space-y-2 border-b border-[#25322d] pb-6">
          <p className="text-xs font-semibold text-[#c9a66b]">CORE_ZERO · Missão 18C</p>
          <h1 className="auth18-display-heading text-3xl font-bold tracking-tight sm:text-4xl">
            Propostas de Autenticação — Player
          </h1>
          <p className="max-w-[65ch] text-sm leading-relaxed text-[#b4bcd0]">
            Três direções autorais executáveis com os endpoints reais do PAM, cadastro simplificado (Nome, Sobrenome e
            E-mail) e login canônico preservado em /login.
          </p>
        </header>

        <section className="grid gap-5 md:grid-cols-3">
          {PROPOSALS.map((p) => (
            <article
              key={p.id}
              className="flex flex-col justify-between rounded-2xl border border-[#2a3933] bg-[#101715] p-5"
            >
              <div className="space-y-2">
                <p className="text-xs font-semibold text-[#16b364]">{p.subtitle}</p>
                <h2 className="auth18-display-heading text-xl font-bold">{p.title}</h2>
                <p className="text-sm leading-relaxed text-[#b4bcd0]">{p.summary}</p>
              </div>
              <div className="mt-5 flex flex-col gap-2">
                <Link
                  href={p.href}
                  className="inline-flex min-h-11 items-center justify-center rounded-md bg-[#16b364] px-4 text-sm font-bold text-[#07190f] hover:bg-[#129a55]"
                >
                  Abrir proposta (Login)
                </Link>
                <Link
                  href={`${p.href}?mode=register`}
                  className="inline-flex min-h-11 items-center justify-center rounded-md border border-[#363c52] bg-[#161e1b] px-4 text-xs font-semibold text-[#f7f8fa] hover:border-[#c9a66b]"
                >
                  Testar cadastro simplificado
                </Link>
              </div>
            </article>
          ))}
        </section>

        <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-[#25322d] pt-5 text-xs text-[#b4bcd0]">
          <span>Modo estático de acessibilidade: adicione ?static=1 a qualquer proposta.</span>
          <Link href="/login" className="inline-flex min-h-11 items-center font-semibold text-[#f7f8fa] hover:text-[#16b364]">
            Voltar ao /login canônico
          </Link>
        </footer>
      </div>
    </main>
  );
}
