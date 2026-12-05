import type { Metadata } from "next";
import "@/styles/presentation-stage-05d.css";

export const metadata: Metadata = {
  title: "corezero. — Palco Interativo Esmeralda Clássica (05D)",
  description:
    "Demonstração educacional animada com EventBook v1 e créditos fictícios FCRED.",
};

export default function MobileShellStageLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
