import Link from "next/link";
import { GuardianLynxExperience } from "@/components/guardian-lynx-14d/GuardianLynxExperience";
import { JadeHareExperience } from "@/components/jade-hare-14d4/JadeHareExperience";
import { QuarantinedDemoNotice } from "@/components/portfolio-10d1/QuarantinedDemoNotice";
import { JackpotVisualDemo } from "@/components/portfolio-10d1/demos/JackpotVisualDemo";
import { MinesVisualDemo } from "@/components/portfolio-10d1/demos/MinesVisualDemo";
import { WheelVisualDemo } from "@/components/portfolio-10d1/demos/WheelVisualDemo";
import { ImperialTigerNativeGame } from "@/components/fortune-tiger/ImperialTigerNativeGame";
import { ImperialTigerOfficialGame } from "@/components/fortune-tiger/ImperialTigerOfficialGame";
import {
  LunarRabbitOfficialGame,
  ObsidianBullOfficialGame,
} from "@/components/obsidian-bull/ObsidianBullOfficialGame";
import { findFortuneDemoSpec } from "@/lib/game-lab-13d2/fixture-provider";

export default async function IsolatedDemoPage({
  params,
  searchParams,
}: {
  params: Promise<{ demo: string }>;
  searchParams: Promise<{ renderer?: string | string[] }>;
}) {
  const { demo } = await params;
  const { renderer } = await searchParams;
  const rendererMode = typeof renderer === "string" ? renderer : "";

  switch (demo) {
    case "obsidian-bull":
      return <ObsidianBullOfficialGame />;
    case "guardian-lynx": {
      const spec = findFortuneDemoSpec("guardian-lynx");
      return spec ? <GuardianLynxExperience spec={spec} /> : <DemoNotFound />;
    }
    case "jade-hare": {
      const spec = findFortuneDemoSpec("jade-hare");
      return spec ? <JadeHareExperience spec={spec} /> : <DemoNotFound />;
    }
    case "lunar-rabbit":
      return <LunarRabbitOfficialGame />;
    case "imperial-tiger":
      // Nativo (DOM/CSS) é o padrão: o Pixi/WebGL trava a aba em navegador sem GPU.
      // ?renderer=pixi mantém o canvas antigo pra comparação.
      return rendererMode === "pixi" ? <ImperialTigerOfficialGame /> : <ImperialTigerNativeGame />;
    case "mines":
      return <MinesVisualDemo />;
    case "wheel":
      return <WheelVisualDemo />;
    case "crash":
      return <QuarantinedDemoNotice title="Trajetória Crash" />;
    case "jackpot":
      return <JackpotVisualDemo />;
    default:
      return <DemoNotFound />;
  }
}

function DemoNotFound() {
  return (
    <main className="cz-mobile-surface cz-min-h-dvh flex flex-col items-center justify-center gap-4 bg-[var(--background)] p-6 text-center text-[var(--foreground)]">
      <h1 className="text-xl font-extrabold">Experiência não encontrada</h1>
      <p className="max-w-md text-sm text-[var(--muted-foreground)]">
        Este título não está disponível no catálogo atual da NobreBet.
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
