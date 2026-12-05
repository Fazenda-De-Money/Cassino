import type { Metadata, Viewport } from "next";
import "@/styles/mobile-safe-area.css";

export const metadata: Metadata = {
  title: "CORE_ZERO — Mobile & Tablet AppShell Preview (T4 · 04B)",
  description:
    "Ambiente isolado de validação para MobileHeader, HamburgerButton, MobileDrawer, MobileSafeArea e MobileFilterSheet.",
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
