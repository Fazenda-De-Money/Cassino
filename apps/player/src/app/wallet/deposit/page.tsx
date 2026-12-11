import type { Metadata } from "next";
import { PlayerShell } from "@/components/layout/PlayerShell";
import { DepositPanel } from "@/components/wallet/DepositPanel";

export const metadata: Metadata = { title: "Depositar · NobreBet (homologação)" };

export default function DepositPage() {
  return (
    <PlayerShell title="Depositar" hidePageHeader>
      <DepositPanel />
    </PlayerShell>
  );
}
