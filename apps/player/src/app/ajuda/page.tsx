import type { Metadata } from "next";
import Link from "next/link";
import { PlayerShell } from "@/components/layout/PlayerShell";
import { getPublishedContent } from "@/lib/server/cms";

export const revalidate = 60;
export const metadata: Metadata = { title: "Ajuda" };

/** Usado quando o CMS está indisponível ou ainda não tem artigos publicados. */
const FALLBACK_HELP = [
  { id: "f1", anchor: "demonstracao", title: "O que é o modo demonstração?", body: "Todas as rodadas usam créditos fictícios do ambiente local. Nenhum valor real é movimentado." },
  { id: "f2", anchor: "conta", title: "Como protejo minha conta?", body: "Ative a verificação em duas etapas em Conta › Segurança e encerre sessões que você não reconhece." },
  { id: "f3", anchor: "uso-responsavel", title: "Onde configuro limites e pausas?", body: "Em Conta › Uso responsável você define limites, pausa voluntária ou autoexclusão." },
];

export default async function HelpPage() {
  const cms = await getPublishedContent();
  const help = cms.help.length ? cms.help : FALLBACK_HELP;
  return (
    <PlayerShell title="Ajuda" subtitle="Perguntas frequentes e informações institucionais">
      <div className="mx-auto grid max-w-3xl gap-8">
        <section aria-labelledby="faq" className="grid gap-3">
          <h2 id="faq" className="text-lg font-semibold">Perguntas frequentes</h2>
          {help.map((a) => (
            <details key={a.id} id={a.anchor} className="rounded-xl border border-white/10 p-4">
              <summary className="cursor-pointer font-medium">{a.title}</summary>
              <p className="mt-2 whitespace-pre-line text-sm opacity-90">{a.body}</p>
            </details>
          ))}
        </section>
        {cms.info.length ? (
          <section aria-label="Informações" className="grid gap-3">
            {cms.info.map((a) => (
              <article key={a.id} id={a.anchor}><h2 className="font-semibold">{a.title}</h2><p className="whitespace-pre-line text-sm opacity-90">{a.body}</p></article>
            ))}
          </section>
        ) : null}
        {cms.institutional.map((i) => (
          <section key={i.id} aria-label={i.heading}><h2 className="font-semibold">{i.heading}</h2><p className="whitespace-pre-line text-sm opacity-90">{i.body}</p></section>
        ))}
        <p className="text-sm opacity-80">Não encontrou o que procurava? <Link className="underline" href="/account/support">Fale com o suporte</Link>.</p>
      </div>
    </PlayerShell>
  );
}
