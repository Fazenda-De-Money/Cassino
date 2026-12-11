import type { Metadata, Viewport } from "next";
import { headers } from "next/headers";
import localFont from "next/font/local";
import { ThemeProvider } from "@/components/providers/ThemeProvider";
import { ToastProvider } from "@/components/providers/ToastProvider";
import { BRAND } from "@/config/brand";
import "./globals.css";
import "@/components/auth-18c/auth-18c.css";

const adminSans = localFont({
  src: [{ path: "./fonts/UbuntuSans-Variable.woff2", weight: "100 800", style: "normal" }],
  variable: "--font-admin-sans",
  display: "swap",
  preload: false,
  fallback: ["system-ui", "sans-serif"],
  adjustFontFallback: "Arial",
});

const editorialDisplay = localFont({
  src: [{ path: "./fonts/NotoSerifDisplay-Bold.woff2", weight: "700", style: "normal" }],
  variable: "--font-editorial-display",
  display: "swap",
  preload: false,
  fallback: ["Georgia", "serif"],
  adjustFontFallback: "Times New Roman",
});

export const metadata: Metadata = {
  title: BRAND.copy.title,
  description: BRAND.copy.description,
  applicationName: BRAND.name,
  icons: {
    icon: [
      { url: BRAND.assets.favicon32, sizes: "32x32", type: "image/png" },
      { url: BRAND.assets.favicon192, sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/brand/nobrebet/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    title: BRAND.copy.title,
    description: BRAND.copy.description,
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
    <html
      lang="pt-BR"
      suppressHydrationWarning
      className={`${adminSans.variable} ${editorialDisplay.variable}`}
    >
      <body className="min-h-screen bg-[var(--background)] text-[var(--foreground)]">
        <ThemeProvider>
          <ToastProvider>{children}</ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
