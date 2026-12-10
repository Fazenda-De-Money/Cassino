import { PlayerShell } from "@/components/layout/PlayerShell";
import { ScreenA } from "@/design-lab/a/ScreensA";

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<{ cat?: string | string[] }>;
}) {
  const sp = await searchParams;
  const initialCat = typeof sp.cat === "string" ? sp.cat : null;

  return (
    <PlayerShell title="Catálogo" hidePageHeader initialCat={initialCat}>
      <ScreenA screen="catalogo" initialCat={initialCat} />
    </PlayerShell>
  );
}
