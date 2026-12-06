import Link from "next/link";

export default function NotFoundPage() {
  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-xl flex-col items-start justify-center px-6 py-12">
      <h1 className="text-2xl font-semibold text-[var(--foreground)]">Página não encontrada</h1>
      <p className="mt-2 text-sm text-[var(--muted-foreground)]">
        A rota solicitada não existe no Player Frontend experimental do CORE_ZERO.
      </p>
      <Link
        href="/"
        className="mt-6 inline-flex min-h-11 items-center rounded-md bg-[var(--primary)] px-4 py-2 text-sm font-semibold text-[var(--primary-foreground)]"
      >
        Ir para Visão Experimental
      </Link>
    </div>
  );
}
