"use client";

import Link from "next/link";
import { EsmeraldaBrandMark } from "@/components/ui/EsmeraldaBrandMark";

export function EmeraldFooter() {
  return (
    <footer
      data-testid="emerald-footer"
      data-shell-footer="emerald"
      className="border-t border-[var(--border)] bg-[var(--surface)]/90 py-8 text-sm text-[var(--muted-foreground)]"
    >
      <div className="mx-auto grid max-w-7xl gap-8 px-4 sm:px-6 md:grid-cols-3">
        <div className="space-y-3">
          <EsmeraldaBrandMark variant="full" href="/" />
          <p className="max-w-xs text-xs leading-relaxed text-[var(--muted-foreground)]">
            Esmeralda Bet em ambiente de homologação com créditos FCRED demonstrativos, sem apostas em
            dinheiro real, depósitos ou saques.
          </p>
        </div>

        <div className="space-y-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--accent-gold)]">
            Experiências
          </h2>
          <ul className="space-y-1.5 text-sm">
            <li>
              <Link href="/catalog" className="hover:text-[var(--foreground)]">
                Catálogo de jogos
              </Link>
            </li>
            <li>
              <Link href="/catalog?category=slots" className="hover:text-[var(--foreground)]">
                Slots temáticos
              </Link>
            </li>
            <li>
              <Link href="/catalog?category=classics" className="hover:text-[var(--foreground)]">
                Clássicos
              </Link>
            </li>
            <li>
              <Link href="/wallet" className="hover:text-[var(--foreground)]">
                Créditos FCRED
              </Link>
            </li>
          </ul>
        </div>

        <div className="space-y-2">
          <h2 className="text-xs font-bold uppercase tracking-wider text-[var(--accent-gold)]">
            Conta &amp; Suporte
          </h2>
          <ul className="space-y-1.5 text-sm">
            <li>
              <Link href="/account" className="hover:text-[var(--foreground)]">
                Central da conta
              </Link>
            </li>
            <li>
              <Link href="/account/security" className="hover:text-[var(--foreground)]">
                Segurança e MFA
              </Link>
            </li>
            <li>
              <Link href="/account/responsible-use" className="hover:text-[var(--foreground)]">
                Uso responsável e privacidade
              </Link>
            </li>
            <li>
              <Link href="/account/support" className="hover:text-[var(--foreground)]">
                Central de ajuda
              </Link>
            </li>
          </ul>
        </div>
      </div>
    </footer>
  );
}
