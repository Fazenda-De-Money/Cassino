import Link from "next/link";
import { FortuneFamilyLabRunner } from "@/components/game-lab-13d2/FortuneFamilyLabRunner";
import { GuardianLynxExperience } from "@/components/guardian-lynx-14d/GuardianLynxExperience";
import { JadeHareExperience } from "@/components/jade-hare-14d4/JadeHareExperience";
import { ObsidianBullExperience } from "@/components/obsidian-bull-13d3/ObsidianBullExperience";
import { findFortuneDemoSpec } from "@/lib/game-lab-13d2/fixture-provider";

export default async function GameLabDemoSlugPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const spec = findFortuneDemoSpec(slug);

  if (!spec) {
    return (
      <main className="cz-mobile-surface cz-min-h-dvh flex flex-col items-center justify-center gap-4 bg-[var(--background)] p-6 text-center text-[var(--foreground)]">
        <h1 className="text-xl font-extrabold">Demonstração não encontrada</h1>
        <p className="max-w-md text-sm text-[var(--muted-foreground)]">
          Apenas as 3 demonstrações originais da família Fortune possuem execução isolada na Missão 13D.2.
        </p>
        <Link
          href="/mobile-shell-preview/game-lab-13d2"
          className="inline-flex min-h-11 items-center rounded-xl bg-[var(--primary)] px-4 text-sm font-bold text-[var(--primary-foreground)]"
        >
          Voltar ao Laboratório 13D.2
        </Link>
      </main>
    );
  }

  if (spec.slug === "guardian-lynx") {
    return <GuardianLynxExperience spec={spec} />;
  }

  if (spec.slug === "jade-hare") {
    return <JadeHareExperience spec={spec} />;
  }

  if (spec.slug === "obsidian-bull") {
    return <ObsidianBullExperience spec={spec} />;
  }

  return <FortuneFamilyLabRunner spec={spec} />;
}
