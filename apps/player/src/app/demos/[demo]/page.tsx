import Link from "next/link";
import { CrashVisualDemo } from "@/components/portfolio-10d1/demos/CrashVisualDemo";
import { JackpotVisualDemo } from "@/components/portfolio-10d1/demos/JackpotVisualDemo";
import { MinesVisualDemo } from "@/components/portfolio-10d1/demos/MinesVisualDemo";
import { WheelVisualDemo } from "@/components/portfolio-10d1/demos/WheelVisualDemo";
import { ImperialTigerOfficialGame } from "@/components/fortune-tiger/ImperialTigerOfficialGame";
import {
  LunarRabbitOfficialGame,
  ObsidianBullOfficialGame,
} from "@/components/obsidian-bull/ObsidianBullOfficialGame";

export default async function IsolatedDemoPage({
  params,
}: {
  params: Promise<{ demo: string }>;
}) {
  const { demo } = await params;

  switch (demo) {
    case "obsidian-bull":
      return <ObsidianBullOfficialGame />;
    case "lunar-rabbit":
      return <LunarRabbitOfficialGame />;
    case "imperial-tiger":
      return <ImperialTigerOfficialGame />;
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
          <h1 className="text-xl font-extrabold">Demonstração não encontrada</h1>
          <p className="max-w-md text-sm text-[var(--muted-foreground)]">
            Esta rota não corresponde a nenhuma demonstração visual isolada do portfólio CORE_ZERO.
          </p>
          <Link
            href="/catalog"
            className="inline-flex min-h-11 items-center rounded-xl bg-[var(--primary)] px-4 text-sm font-bold text-[var(--primary-foreground)]"
          >
            Voltar ao catálogo
          </Link>
        </main>
      );
  }
}
