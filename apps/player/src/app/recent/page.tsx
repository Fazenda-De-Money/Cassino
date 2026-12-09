import { PlayerShell } from "@/components/layout/PlayerShell";
import { ScreenA } from "@/design-lab/a/ScreensA";

export default function Page() {
  return (
    <PlayerShell title="Recentes" hidePageHeader>
      <ScreenA screen="recentes" />
    </PlayerShell>
  );
}
