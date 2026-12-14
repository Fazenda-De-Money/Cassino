import type { Metadata } from "next";
import { DesignEngineeringLabClient } from "@/components/design-engineering/DesignEngineeringLabClient";

export const metadata: Metadata = {
  title: "NobreBet Design Engineering Lab (02)",
  robots: { index: false, follow: false },
};

export default function DesignEngineeringLabPage() {
  return <DesignEngineeringLabClient />;
}
