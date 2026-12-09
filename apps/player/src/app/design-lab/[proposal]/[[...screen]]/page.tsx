import { notFound } from "next/navigation";
import { LAB_PROPOSALS } from "@/design-lab/data";
import { ProposalScreen } from "@/design-lab/registry";

const SCREENS = new Set(["", "catalogo", "favoritos", "recentes", "conta", "notificacoes", "suporte", "acesso"]);

export default async function ProposalPage({ params }: { params: Promise<{ proposal: string; screen?: string[] }> }) {
  const { proposal, screen } = await params;
  const p = LAB_PROPOSALS.find((x) => x.slug === proposal);
  const s = (screen ?? []).join("/");
  if (!p || !SCREENS.has(s)) notFound();
  return <ProposalScreen proposal={p.key} screen={s} />;
}
