import Link from "next/link";
import { ResponsiveContainer } from "@/components/layout/ResponsiveContainer";

/** Rodapé discreto em 3 colunas alinhado à Proposta A — Esmeralda Clássica. */
export function EmeraldFooter() {
  return (
    <footer
      data-shell-footer="emerald"
      className="border-t border-[var(--border)] bg-[var(--card)] py-7"
    >
      <ResponsiveContainer className="grid gap-6 md:grid-cols-[1.4fr_1fr_1fr]">
        <div>
          <span className="text-[22px] font-normal tracking-[-0.02em] text-[var(--foreground)]">
            core<strong className="font-bold">zero</strong>
            <span className="font-extrabold text-[var(--primary)]">.</span>
          </span>
          <p className="mt-2 max-w-[38ch] text-[13px] text-[var(--muted-foreground)]">
            Demonstração visual interativa com créditos fictícios FCRED sem valor monetário.
          </p>
        </div>

        <div>
          <strong className="mb-2 block text-xs font-bold uppercase tracking-[0.06em] text-[var(--muted-foreground)]">
            Modelos
          </strong>
          <Link href="/simulation/roulette_eu" className="flex min-h-11 items-center text-sm text-[var(--foreground)] hover:text-[var(--primary)] hover:underline">
            Roleta Europeia
          </Link>
          <Link href="/simulation/slots_3x1" className="flex min-h-11 items-center text-sm text-[var(--foreground)] hover:text-[var(--primary)] hover:underline">
            Cilindros 3×1
          </Link>
          <Link href="/simulation/dice" className="flex min-h-11 items-center text-sm text-[var(--foreground)] hover:text-[var(--primary)] hover:underline">
            Dado D6
          </Link>
          <Link href="/simulation/coinflip" className="flex min-h-11 items-center text-sm text-[var(--foreground)] hover:text-[var(--primary)] hover:underline">
            Cara ou Coroa
          </Link>
          <Link href="/simulation/plinko" className="flex min-h-11 items-center text-sm text-[var(--foreground)] hover:text-[var(--primary)] hover:underline">
            Pirâmide Plinko
          </Link>
          <Link href="/simulation/limbo" className="flex min-h-11 items-center text-sm text-[var(--foreground)] hover:text-[var(--primary)] hover:underline">
            Multiplicador Alvo
          </Link>
        </div>

        <div>
          <strong className="mb-2 block text-xs font-bold uppercase tracking-[0.06em] text-[var(--muted-foreground)]">
            Transparência
          </strong>
          <Link href="/verification" className="flex min-h-11 items-center text-sm text-[var(--foreground)] hover:text-[var(--primary)] hover:underline">
            Regras Probabilísticas
          </Link>
          <Link href="/history" className="flex min-h-11 items-center text-sm text-[var(--foreground)] hover:text-[var(--primary)] hover:underline">
            Auditoria de Rodadas
          </Link>
          <Link href="/settings" className="flex min-h-11 items-center text-sm text-[var(--foreground)] hover:text-[var(--primary)] hover:underline">
            Limites Educacionais
          </Link>
          <Link href="/admin" className="flex min-h-11 items-center text-sm text-[var(--foreground)] hover:text-[var(--primary)] hover:underline">
            Painel Administrativo
          </Link>
        </div>
      </ResponsiveContainer>
    </footer>
  );
}
