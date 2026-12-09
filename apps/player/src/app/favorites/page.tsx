import { PlayerShell } from "@/components/layout/PlayerShell";
import { ScreenA } from "@/design-lab/a/ScreensA";

export default function Page() {
  return (
    <PlayerShell title="Favoritos" hidePageHeader>
      <ScreenA screen="favoritos" />
    </PlayerShell>
  );
}
