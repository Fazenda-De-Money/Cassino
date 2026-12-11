import Link from "next/link";
import { BRAND } from "@/config/brand";

export default function BackofficeNotFoundPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-[var(--background)] px-6 py-12 text-[var(--foreground)]">
      <section className="w-full max-w-md rounded-2xl border border-[var(--border)] bg-[var(--card)] p-8 text-center shadow-xl">
        <img
          src={BRAND.assets.symbol}
          alt={BRAND.name}
          width={48}
          height={48}
          className="mx-auto mb-4 h-12 w-12 object-contain"
        />
        <p className="font-mono text-xs font-semibold tracking-widest text-[var(--primary)]">ERRO 404</p>
        <h1 className="mt-2 text-2xl font-bold">Página não encontrada no Backoffice</h1>
        <p className="mt-2 text-sm text-[var(--muted-foreground)]">
          O endereço solicitado não existe neste console administrativo isolado ou foi movido.
        </p>
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <Link
            href="/backoffice"
            className="inline-flex min-h-11 items-center justify-center rounded-lg bg-[var(--primary)] px-5 text-sm font-semibold text-[var(--primary-foreground)] hover:opacity-90"
          >
            Voltar ao painel
          </Link>
          <Link
            href="/login"
            className="inline-flex min-h-11 items-center justify-center rounded-lg border border-[var(--border)] px-5 text-sm font-semibold text-[var(--foreground)] hover:border-[var(--primary)]"
          >
            Ir para login
          </Link>
        </div>
      </section>
    </main>
  );
}
