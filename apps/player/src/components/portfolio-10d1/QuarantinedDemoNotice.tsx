"use client";

import { ArrowLeft, ShieldAlert } from "lucide-react";
import Link from "next/link";
import { useGameReturnHref } from "@/lib/navigation/use-game-return";

/**
 * Aviso canônico para títulos isolados por quarentena de segurança (ex.: /demos/crash).
 */
export function QuarantinedDemoNotice({ title }: { title: string }) {
  const returnHref = useGameReturnHref();

  return (
    <main className="cz-mobile-surface cz-min-h-dvh flex flex-col items-center justify-center bg-[#0b1411] p-6 text-[#f5f7f4]">
      <section
        aria-labelledby="quarantined-demo-title"
        data-testid="quarantined-demo-panel"
        className="w-full max-w-lg rounded-2xl border border-[#244335] bg-[#101c18] p-6 shadow-xl"
      >
        <div className="mb-4 inline-flex h-11 w-11 items-center justify-center rounded-xl border border-[#d9b56a]/30 bg-[#d9b56a]/10 text-[#e9cb88]">
          <ShieldAlert aria-hidden="true" className="h-5 w-5" />
        </div>
        <h1 id="quarantined-demo-title" className="text-xl font-bold text-[#f5f7f4]">
          {title} — Título em quarentena
        </h1>
        <p className="mt-2 text-sm leading-relaxed text-[#b7c8bf]">
          Esta demonstração foi bloqueada e removida do catálogo ativo por decisão de segurança nesta etapa de
          homologação privada. Nenhuma simulação ou endpoint de rodada está ativo neste endereço.
        </p>
        <div className="mt-5">
          <Link
            href={returnHref}
            data-testid="quarantined-back-link"
            className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#10c27a] px-4 text-sm font-bold text-[#052318] transition-colors hover:bg-[#19d68a]"
          >
            <ArrowLeft aria-hidden="true" className="h-4 w-4" />
            <span>Voltar ao catálogo</span>
          </Link>
        </div>
      </section>
    </main>
  );
}
