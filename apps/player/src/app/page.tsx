import { EmeraldHeroBanner } from "@/components/home/EmeraldHeroBanner";
import { EmeraldHomeShowcase } from "@/components/home/EmeraldHomeShowcase";
import { PlayerShell } from "@/components/layout/PlayerShell";

export default function HomePage() {
  return (
    <PlayerShell
      title="Esmeralda Bet · Início"
      heroSlot={<EmeraldHeroBanner />}
      showFooter
    >
      <EmeraldHomeShowcase />
    </PlayerShell>
  );
}
