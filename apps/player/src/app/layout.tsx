import type { Metadata, Viewport } from "next";
import { QueryProvider } from "@/components/providers/QueryProvider";
import "./globals.css";
import "@/styles/mobile-safe-area.css";
import "@/styles/motion-tokens.css";
import "@/styles/presentation-stage-05d.css";

export const metadata: Metadata = {
  title: "CORE_ZERO Player — Laboratório Experimental FCRED",
  description:
    "Interface experimental não monetária do CORE_ZERO para catálogo matemático, carteira FCRED, Simulation Studio e controles PAM.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" data-theme="dark">
      <body>
        <QueryProvider>{children}</QueryProvider>
      </body>
    </html>
  );
}
