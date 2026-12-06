import Link from "next/link";
import { CanonicalPortfolioStage } from "@/components/portfolio-10d1/CanonicalPortfolioStage";
import { CrashVisualDemo } from "@/components/portfolio-10d1/demos/CrashVisualDemo";
import { JackpotVisualDemo } from "@/components/portfolio-10d1/demos/JackpotVisualDemo";
import { MinesVisualDemo } from "@/components/portfolio-10d1/demos/MinesVisualDemo";
import { WheelVisualDemo } from "@/components/portfolio-10d1/demos/WheelVisualDemo";

export default async function PortfolioGamePage({
  params,
}: {
  params: Promise<{ game: string }>;
}) {
  const { game } = await params;

  switch (game) {
    case "roulette":
      return <CanonicalPortfolioStage modelId="roulette_eu" />;
    case "slots":
      return <CanonicalPortfolioStage modelId="slots_3x1" />;
    case "dice":
      return <CanonicalPortfolioStage modelId="dice" />;
    case "coinflip":
      return <CanonicalPortfolioStage modelId="coinflip" />;
    case "mines":
      return <MinesVisualDemo />;
    case "wheel":
      return <WheelVisualDemo />;
    case "crash":
      return <CrashVisualDemo />;
    case "jackpot":
      return <JackpotVisualDemo />;
    default:
      return (
        <main className="cz-mobile-surface cz-min-h-dvh flex flex-col items-center justify-center gap-4 bg-[var(--background)] p-6 text-center text-[var(--foreground)]">
          <h1 className="text-xl font-extrabold">Interface experimental não encontrada</h1>
          <p className="max-w-md text-sm text-[var(--muted-foreground)]">
            A rota informada não faz parte das 8 interfaces do portfólio Esmeralda Clássica.
          </p>
          <Link
            href="/mobile-shell-preview/portfolio"
            className="inline-flex min-h-11 items-center rounded-xl bg-[var(--primary)] px-4 text-sm font-bold text-[var(--primary-foreground)]"
          >
            Voltar para a galeria
          </Link>
        </main>
      );
  }
}
