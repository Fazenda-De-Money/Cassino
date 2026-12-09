import type { Metadata } from "next";
import localFont from "next/font/local";
import "@/design-lab/shared/lab-base.css";
import "@/design-lab/a/a.css";
import "@/design-lab/b/b.css";
import "@/design-lab/c/c.css";
import "@/design-lab/hub.css";

// Fontes locais licenciadas (ver docs/design-lab/README.md): Ubuntu Sans (variável wdth/wght)
// e Noto Sans Display (OFL 1.1). Noto Serif Display já é servida pelo layout raiz.
const ubuntu = localFont({
  src: [{ path: "./fonts/UbuntuSans-Variable.ttf", weight: "100 800", style: "normal" }],
  variable: "--font-lab-ubuntu",
  display: "swap",
  preload: false,
});
const notoDisplay = localFont({
  src: [
    { path: "./fonts/NotoSansDisplay-Regular.ttf", weight: "400", style: "normal" },
    { path: "./fonts/NotoSansDisplay-Bold.ttf", weight: "700", style: "normal" },
  ],
  variable: "--font-lab-noto-display",
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  title: "Design Lab — Esmeralda Bet (homologação)",
  robots: { index: false, follow: false },
};

export default function DesignLabLayout({ children }: { children: React.ReactNode }) {
  return <div className={`${ubuntu.variable} ${notoDisplay.variable}`}>{children}</div>;
}
