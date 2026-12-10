import { PlayerShell } from "@/components/layout/PlayerShell";
import { ScreenA } from "@/design-lab/a/ScreensA";
import { getPublishedContent } from "@/lib/server/cms";

// Revalida a cada 60 s mesmo quando o CMS estava fora no build; a publicação invalida antes via tag.
export const revalidate = 60;

export default async function HomePage() {
  const cms = await getPublishedContent();
  return (
    <PlayerShell title="Início" hidePageHeader>
      <ScreenA screen="" cms={cms} />
    </PlayerShell>
  );
}
