"use client";

import Link from "next/link";
import { WalletHeader } from "@/components/layout/canonical/WalletHeader";
import type { WalletState } from "@/components/layout/canonical/wallet";

// FIXTURES DE HOMOLOGAÇÃO — valores fictícios, identificados como tal; não vêm do ledger.
const ROWS: Array<{ id: string; state: WalletState; hidden?: boolean }> = [
  { id: "WALLET_LOADING", state: { kind: "WALLET_LOADING" } },
  { id: "WALLET_AVAILABLE", state: { kind: "WALLET_AVAILABLE", label: "1.000,00 FCRED" } },
  { id: "WALLET_AVAILABLE (valor longo)", state: { kind: "WALLET_AVAILABLE", label: "12.345.678,90 FCRED" } },
  { id: "WALLET_HIDDEN", state: { kind: "WALLET_AVAILABLE", label: "1.000,00 FCRED" }, hidden: true },
  { id: "WALLET_UNAVAILABLE", state: { kind: "WALLET_UNAVAILABLE" } },
  { id: "WALLET_ERROR", state: { kind: "WALLET_ERROR" } },
];

/** Prévia dos estados da carteira no header (rota isolada de homologação). */
export default function WalletPreview() {
  return (
    <div className="lab-root pa wpv">
      <div className="lab-strip" role="note">
        <span>Prévia da carteira · fixtures de homologação, sem saldo real</span>
        <Link href="/design-lab">Voltar ao Design Lab</Link>
      </div>
      <main className="wpv-main">
        <h1>Carteira no header — estados</h1>
        {ROWS.map((r) => (
          <section key={r.id} className="wpv-row" aria-label={r.id}>
            <p className="wpv-tag">{r.id}</p>
            <div className="pa-header wpv-header">
              <img src="/brand/nobrebet/symbol-nav.webp" alt="" width={36} height={36} />
              <div className="pa-actions">
                <WalletHeader preview={r.state} previewHidden={r.hidden} />
                <span className="lab-avatar" aria-hidden>VD</span>
              </div>
            </div>
          </section>
        ))}
      </main>
    </div>
  );
}
