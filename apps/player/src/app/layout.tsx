import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import localFont from "next/font/local";
import { QueryProvider } from "@/components/providers/QueryProvider";
import { TelemetryBeacon } from "@/components/telemetry/TelemetryBeacon";
import { BRAND } from "@/config/brand";
import "./globals.css";
import "@/styles/mobile-safe-area.css";
import "@/styles/motion-tokens.css";
import "@/styles/presentation-stage-05d.css";
import "@/styles/auth-18c.css";

const emeraldSans = localFont({
  src: [{ path: "./design-lab/fonts/UbuntuSans-Variable.woff2", weight: "100 800", style: "normal" }],
  variable: "--font-emerald-sans",
  display: "swap",
  preload: false,
  fallback: ["system-ui", "sans-serif"],
  adjustFontFallback: "Arial",
});

const emeraldDisplay = localFont({
  src: [{ path: "./design-lab/fonts/NotoSansDisplay-Bold.woff2", weight: "700", style: "normal" }],
  variable: "--font-emerald-display",
  display: "swap",
  preload: false,
  fallback: ["Ubuntu Sans", "system-ui", "sans-serif"],
  adjustFontFallback: "Arial",
});

export const metadata: Metadata = {
  title: BRAND.copy.homeTitle,
  description: BRAND.copy.homeDescription,
  applicationName: BRAND.name,
  icons: {
    icon: [
      { url: BRAND.assets.favicon32, sizes: "32x32", type: "image/png" },
      { url: BRAND.assets.favicon192, sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: BRAND.assets.appleTouchIcon, sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    title: BRAND.copy.homeTitle,
    description: BRAND.copy.homeDescription,
    siteName: BRAND.name,
    locale: "pt_BR",
    type: "website",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: dark)", color: "#121212" },
    { media: "(prefers-color-scheme: light)", color: "#F2EDE7" },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const hdrs = await headers();
  void hdrs.get("x-nonce");
  return (
    <html lang="pt-BR" data-theme="dark" className={`${emeraldSans.variable} ${emeraldDisplay.variable}`}>
      <body>
        <QueryProvider>{children}</QueryProvider>
        <TelemetryBeacon />
      </body>
    </html>
  );
}
