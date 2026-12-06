"use client";

import Link from "next/link";
import { Button } from "@/components/ui/Button";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-xl flex-col items-start justify-center px-6 py-12">
      <h1 className="text-2xl font-semibold text-[var(--foreground)]">Falha ao carregar esta visualização</h1>
      <p className="mt-2 text-sm text-[var(--muted-foreground)]">
        {error.message || "Ocorreu um erro inesperado no ambiente experimental."}
      </p>
      <div className="mt-6 flex flex-wrap gap-3">
        <Button onClick={reset}>Recarregar visualização</Button>
        <Link
          href="/"
          className="inline-flex min-h-11 items-center rounded-md border border-[var(--border)] bg-[var(--muted)] px-4 py-2 text-sm font-semibold text-[var(--foreground)]"
        >
          Voltar ao início
        </Link>
      </div>
    </div>
  );
}
