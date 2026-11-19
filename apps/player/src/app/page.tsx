import { EmeraldHeroBanner } from "@/components/home/EmeraldHeroBanner";
import { EmeraldHomeShowcase } from "@/components/home/EmeraldHomeShowcase";
import { PlayerShell } from "@/components/layout/PlayerShell";

export default function HomePage() {
  return (
    <PlayerShell
      title="Simulações Clássicas em Alta Definição"
      heroSlot={<EmeraldHeroBanner />}
      showFooter
    >
      <EmeraldHomeShowcase />
    </PlayerShell>
  );
}
