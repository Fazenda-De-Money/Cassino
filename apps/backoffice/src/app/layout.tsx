import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import { ThemeProvider } from "@/components/providers/ThemeProvider";
import { ToastProvider } from "@/components/providers/ToastProvider";
import "./globals.css";
import "@/components/auth-18c/auth-18c.css";

const adminSans = localFont({
  src: [
    { path: "./fonts/LiberationSans-Regular.ttf", weight: "400", style: "normal" },
    { path: "./fonts/LiberationSans-Bold.ttf", weight: "700", style: "normal" },
  ],
  variable: "--font-admin-sans",
  display: "swap",
  preload: false,
  fallback: ["system-ui", "sans-serif"],
  adjustFontFallback: "Arial",
});

const adminMono = localFont({
  src: [{ path: "./fonts/LiberationMono-Regular.ttf", weight: "400", style: "normal" }],
  variable: "--font-admin-mono",
  display: "swap",
  preload: false,
  fallback: ["ui-monospace", "monospace"],
  adjustFontFallback: false,
});

const editorialDisplay = localFont({
  src: [
    { path: "./fonts/NotoSerifDisplay-Regular.ttf", weight: "400", style: "normal" },
    { path: "./fonts/NotoSerifDisplay-Bold.ttf", weight: "700", style: "normal" },
  ],
  variable: "--font-editorial-display",
  display: "swap",
  preload: false,
  fallback: ["Georgia", "serif"],
  adjustFontFallback: "Times New Roman",
});

export const metadata: Metadata = {
  title: "Esmeralda Bet · Console Administrativo",
  description:
    "Console administrativo institucional isolado com MFA obrigatório, RBAC e dados exclusivamente sintéticos de homologação.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="pt-BR"
      suppressHydrationWarning
      className={`${adminSans.variable} ${adminMono.variable} ${editorialDisplay.variable}`}
    >
      <body className="min-h-screen bg-[var(--background)] text-[var(--foreground)]">
        <ThemeProvider>
          <ToastProvider>{children}</ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
