import { PlayerShell } from "@/components/layout/PlayerShell";
import { EmeraldStorybook } from "@/components/storybook/EmeraldStorybook";

export default function StorybookPage() {
  return (
    <PlayerShell
      title="Storybook Local · Esmeralda Clássica"
      subtitle="Catálogo vivo dos 11 componentes compartilhados e seus estados visuais nos temas escuro e claro."
      showFooter
    >
      <EmeraldStorybook />
    </PlayerShell>
  );
}
