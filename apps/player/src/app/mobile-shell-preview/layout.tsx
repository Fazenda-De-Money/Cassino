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
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#181a22" },
    { media: "(prefers-color-scheme: light)", color: "#f6f8fb" },
  ],
};

export default function MobileShellPreviewLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}
