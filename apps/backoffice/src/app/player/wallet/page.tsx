"use client";

import { useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { DataTable } from "@/components/ui/DataTable";
import { Badge, KpiCard, SectionPanel } from "@/components/ui/primitives";
import { apiFetch } from "@/lib/client/api";

interface LedgerTx {
  id: string;
  entry_type: string;
  amount_credits: number;
  balance_after: number;
  status: string;
  reference_id: string;
  created_at: string;
}

interface RewardGrant {
  id: string;
  campaign_title: string;
  points_amount: number;
  status: string;
  expires_at: string;
  created_at: string;
}

function WalletContent() {
  const [available, setAvailable] = useState(0);
  const [locked, setLocked] = useState(0);
  const [points, setPoints] = useState(0);
  const [txs, setTxs] = useState<LedgerTx[]>([]);
  const [grants, setGrants] = useState<RewardGrant[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      apiFetch<{
        wallet?: { available_credits: number; locked_credits: number };
        rewardWallet?: { points_balance: number };
      }>("/api/v1/pam/wallet"),
      apiFetch<{ transactions: LedgerTx[] }>("/api/v1/pam/transactions"),
      apiFetch<{ grants: RewardGrant[] }>("/api/v1/pam/rewards"),
    ])
      .then(([w, t, r]) => {
        setAvailable(w.wallet?.available_credits ?? 0);
        setLocked(w.wallet?.locked_credits ?? 0);
        setPoints(w.rewardWallet?.points_balance ?? 0);
        setTxs(t.transactions);
        setGrants(r.grants);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard label="Créditos Virtuais Disponíveis (Ledger)" value={`${available} VCR`} hint="Somente leitura · sem valor real" />
        <KpiCard label="Créditos Reservados (Ledger)" value={`${locked} VCR`} hint="Reservas pendentes" />
        <KpiCard label="Pontos de Recompensa (Separado)" value={`${points} PTS`} hint="Não conversíveis em dinheiro ou VCR" />
      </div>

      <SectionPanel title="Extrato da Carteira Virtual (Ledger)" subtitle="Lançamentos confirmados imutáveis">
        <DataTable
          loading={loading}
          rows={txs}
          rowKey={(r) => r.id}
          columns={[
            { key: "dt", header: "Data", render: (r) => <span className="font-mono text-xs">{r.created_at}</span> },
            { key: "tp", header: "Tipo", render: (r) => <Badge tone="info">{r.entry_type}</Badge> },
            { key: "am", header: "Valor (VCR)", render: (r) => <span className="font-mono">{r.amount_credits}</span> },
            { key: "bal", header: "Saldo Após", render: (r) => <span className="font-mono">{r.balance_after}</span> },
            { key: "ref", header: "Referência", render: (r) => <span className="font-mono text-xs">{r.reference_id}</span> },
          ]}
        />
      </SectionPanel>

      <SectionPanel title="Histórico de Recompensas (Pontos Não Conversíveis)" subtitle="Sistema isolado do ledger financeiro">
        <DataTable
          loading={loading}
          rows={grants}
          rowKey={(r) => r.id}
          columns={[
            { key: "camp", header: "Campanha", render: (r) => r.campaign_title },
            { key: "pts", header: "Pontos", render: (r) => <span className="font-mono">{r.points_amount} PTS</span> },
            {
              key: "st",
              header: "Estado",
              render: (r) => (
                <Badge tone={r.status === "GRANTED" ? "success" : r.status === "REVOKED" ? "danger" : "warning"}>
                  {r.status}
                </Badge>
              ),
            },
            { key: "exp", header: "Expira em", render: (r) => <span className="font-mono text-xs">{r.expires_at}</span> },
          ]}
        />
      </SectionPanel>
    </div>
  );
}

export default function PlayerWalletPage() {
  return <AppShell mode="player" title="Carteira Virtual & Pontos de Recompensa">{() => <WalletContent />}</AppShell>;
}
