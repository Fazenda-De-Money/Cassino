import type { Metadata } from "next";
import { InteractionLabClient } from "@/components/interaction-lab/InteractionLabClient";

export const metadata: Metadata = {
  title: "Interaction Lab & Morphing Sidebar V1 — NobreBet",
  robots: { index: false, follow: false },
};

export default function InteractionLabPage() {
  return <InteractionLabClient />;
}
