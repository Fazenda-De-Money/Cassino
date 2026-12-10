import { PlayerShell } from "@/components/layout/PlayerShell";
import { ScreenA } from "@/design-lab/a/ScreensA";
import { getPublishedContent } from "@/lib/server/cms";

// SSR por requisição (CSP com nonce único por resposta, SECURITY-03). O conteúdo do CMS vem do cache de dados
// (60 s + tag invalidada na publicação), então não há consulta ao CMS a cada visita.

export default async function HomePage() {
  const cms = await getPublishedContent();
  return (
    <PlayerShell title="Início" hidePageHeader>
      <ScreenA screen="" cms={cms} />
    </PlayerShell>
  );
}
