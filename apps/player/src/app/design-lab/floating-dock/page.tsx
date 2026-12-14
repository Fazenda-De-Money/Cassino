import type { Metadata } from "next";
import { FloatingDockLabClient } from "@/components/floating-dock/FloatingDockLabClient";

export const metadata: Metadata = {
  title: "Nobre Floating Dock Lab (V1) — NobreBet",
  robots: { index: false, follow: false },
};

export default function FloatingDockLabPage() {
  return <FloatingDockLabClient />;
}
