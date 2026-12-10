"use client";

import Link from "next/link";
import { Button } from "@/components/ui/Button";
import { ReportNavigationError } from "@/components/telemetry/ReportNavigationError";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-xl flex-col items-start justify-center px-6 py-12">
      <ReportNavigationError kind="client_error" />
      <h1 className="text-2xl font-semibold text-[var(--foreground)]">Não foi possível carregar esta página</h1>
      <p className="mt-2 text-sm text-[var(--muted-foreground)]">
        Ocorreu uma instabilidade temporária ao carregar o conteúdo. Tente novamente em instantes.
      </p>
      {error.digest ? (
        <p className="mt-1 font-mono text-xs text-[var(--muted-foreground)]">Referência: {error.digest}</p>
      ) : null}
      <div className="mt-6 flex flex-wrap gap-3">
        <Button onClick={reset}>Tentar novamente</Button>
        <Link
          href="/"
          className="inline-flex min-h-11 items-center rounded-full border border-[var(--border)] bg-[var(--muted)] px-5 py-2 text-sm font-semibold text-[var(--foreground)]"
        >
          Voltar ao início
        </Link>
      </div>
    </div>
  );
}
