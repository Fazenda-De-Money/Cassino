import type { Metadata, Viewport } from "next";
import "@/styles/mobile-safe-area.css";
import "@/styles/motion-tokens.css";

export const metadata: Metadata = {
  title: "corezero. — Esmeralda Clássica Mobile & Tablet",
  description:
    "Adaptação mobile e tablet da Proposta A (Esmeralda Clássica) com créditos fictícios FCRED.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function MobileShellPreviewLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
