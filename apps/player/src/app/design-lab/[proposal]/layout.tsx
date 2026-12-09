import { notFound } from "next/navigation";
import { LAB_PROPOSALS } from "@/design-lab/data";
import { ProposalFrame } from "@/design-lab/registry";

export function generateStaticParams() {
  return LAB_PROPOSALS.map((p) => ({ proposal: p.slug }));
}

export default async function ProposalLayout({ children, params }: { children: React.ReactNode; params: Promise<{ proposal: string }> }) {
  const { proposal } = await params;
  const p = LAB_PROPOSALS.find((x) => x.slug === proposal);
  if (!p) notFound();
  return <ProposalFrame proposal={p.key}>{children}</ProposalFrame>;
}
