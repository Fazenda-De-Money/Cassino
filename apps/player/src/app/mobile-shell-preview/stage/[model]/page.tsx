import Link from "next/link";
import { EmeraldStageWorkspace } from "@/components/presentation-05d/EmeraldStageWorkspace";
import type { PresentationModelId } from "@/lib/presentation/event-book-types";

const ALLOWED_MODELS = new Set<PresentationModelId>([
  "roulette_eu",
  "slots_3x1",
  "dice",
  "coinflip",
  "plinko",
  "limbo",
]);

export default async function MobileShellStageByModelPage({
  params,
}: {
  params: Promise<{ model: string }>;
}) {
  const { model } = await params;
  if (!ALLOWED_MODELS.has(model as PresentationModelId)) {
    return (
      <main className="cz-mobile-surface cz-min-h-dvh flex flex-col items-center justify-center gap-4 bg-[var(--background)] p-6 text-center text-[var(--foreground)]">
        <h1 className="text-xl font-extrabold">Modelo educacional não encontrado</h1>
        <p className="max-w-md text-sm text-[var(--muted-foreground)]">
          O modelo informado não faz parte dos quatro contratos congelados do catálogo.
        </p>
        <Link
          href="/mobile-shell-preview"
          className="inline-flex min-h-11 items-center rounded-lg bg-[var(--primary)] px-4 text-sm font-bold text-[var(--primary-foreground)]"
        >
          Voltar ao catálogo
        </Link>
      </main>
    );
  }

  return <EmeraldStageWorkspace initialModelId={model as PresentationModelId} />;
}
