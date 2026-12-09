import type { Metadata } from "next";
import localFont from "next/font/local";
import { notFound } from "next/navigation";
import "@/design-lab/shared/lab-base.css";
import "@/design-lab/a/a.css";
import "@/design-lab/b/b.css";
import "@/design-lab/c/c.css";
import "@/design-lab/hub.css";

// Fontes locais licenciadas (ver docs/design-lab/README.md): Ubuntu Sans (variável wdth/wght)
// e Noto Sans Display / Noto Serif Display (OFL 1.1), em subsets WOFF2 latinos.
const ubuntu = localFont({
  src: [{ path: "./fonts/UbuntuSans-Variable.woff2", weight: "100 800", style: "normal" }],
  variable: "--font-lab-ubuntu",
  display: "swap",
  preload: false,
});
const notoDisplay = localFont({
  src: [
    { path: "./fonts/NotoSansDisplay-Regular.woff2", weight: "400", style: "normal" },
    { path: "./fonts/NotoSansDisplay-Bold.woff2", weight: "700", style: "normal" },
  ],
  variable: "--font-lab-noto-display",
  display: "swap",
  preload: false,
});

const serif = localFont({
  src: [{ path: "./fonts/NotoSerifDisplay-Bold.woff2", weight: "700", style: "normal" }],
  variable: "--font-lab-serif",
  display: "swap",
  preload: false,
});

export const metadata: Metadata = {
  title: "Design Lab — Esmeralda Bet (homologação)",
  robots: { index: false, follow: false },
};

export default function DesignLabLayout({ children }: { children: React.ReactNode }) {
  // Prévias com fixtures (saldos e perfis fictícios) não fazem parte do produto: fora de dev só com DESIGN_LAB=1.
  if (process.env.NODE_ENV === "production" && process.env.DESIGN_LAB !== "1") notFound();
  return <div className={`${ubuntu.variable} ${notoDisplay.variable} ${serif.variable}`}>{children}</div>;
}
