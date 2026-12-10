import Link from "next/link";
import { ReportNavigationError } from "@/components/telemetry/ReportNavigationError";

export default function NotFoundPage() {
  return (
    <div className="mx-auto flex min-h-[100dvh] max-w-xl flex-col items-start justify-center px-6 py-12">
      <ReportNavigationError kind="not_found" />
      <h1 className="text-2xl font-semibold text-[var(--foreground)]">Página não encontrada</h1>
      <p className="mt-2 text-sm text-[var(--muted-foreground)]">
        O endereço solicitado não está disponível na Esmeralda Bet.
      </p>
      <Link
        href="/"
        className="mt-6 inline-flex min-h-11 items-center rounded-full bg-[var(--primary)] px-5 py-2 text-sm font-bold text-[var(--primary-foreground)]"
      >
        Ir para o início
      </Link>
    </div>
  );
}
