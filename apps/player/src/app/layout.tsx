import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { QueryProvider } from "@/components/providers/QueryProvider";
import "./globals.css";
import "@/styles/mobile-safe-area.css";
import "@/styles/motion-tokens.css";
import "@/styles/presentation-stage-05d.css";
import "@/styles/auth-18c.css";

const emeraldSans = localFont({
  src: [
    { path: "./fonts/LiberationSans-Regular.ttf", weight: "400", style: "normal" },
    { path: "./fonts/LiberationSans-Bold.ttf", weight: "700", style: "normal" },
  ],
  variable: "--font-emerald-sans",
  display: "swap",
  preload: false,
  fallback: ["system-ui", "sans-serif"],
  adjustFontFallback: "Arial",
});

const emeraldMono = localFont({
  src: [{ path: "./fonts/LiberationMono-Regular.ttf", weight: "400", style: "normal" }],
  variable: "--font-emerald-mono",
  display: "swap",
  preload: false,
  fallback: ["ui-monospace", "monospace"],
  adjustFontFallback: false,
});

const emeraldDisplay = localFont({
  src: [
    { path: "./fonts/NotoSerifDisplay-Regular.ttf", weight: "400", style: "normal" },
    { path: "./fonts/NotoSerifDisplay-Bold.ttf", weight: "700", style: "normal" },
  ],
  variable: "--font-emerald-display",
  display: "swap",
  preload: false,
  fallback: ["Georgia", "serif"],
  adjustFontFallback: "Times New Roman",
});

export const metadata: Metadata = {
  title: "Esmeralda Bet — Experiência Interativa",
  description:
    "Plataforma Esmeralda Bet em ambiente de homologação com créditos demonstrativos FCRED, catálogo de jogos e central de conta.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#0B1411" },
    { media: "(prefers-color-scheme: light)", color: "#F5F8F6" },
  ],
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR" data-theme="dark" className={`${emeraldSans.variable} ${emeraldMono.variable} ${emeraldDisplay.variable}`}>
      <body>
        <QueryProvider>{children}</QueryProvider>
      </body>
    </html>
  );
}
