"use client";

import { useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { DataTable } from "@/components/ui/DataTable";
import { Badge, SectionPanel } from "@/components/ui/primitives";
import { apiFetch } from "@/lib/client/api";

interface RoundRow {
  id: string;
  game_code: string;
  game_name: string;
  wager_credits: number;
  payout_credits: number;
  outcome: string;
  provably_fair_hash: string;
  settled_at: string;
}

function RoundsContent() {
  const [rounds, setRounds] = useState<RoundRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ rounds: RoundRow[] }>("/api/v1/pam/rounds")
      .then((res) => setRounds(res.rounds))
      .finally(() => setLoading(false));
  }, []);

  return (
    <SectionPanel title="Histórico de Rodadas Simuladas" subtitle="Registros imutáveis com hash provably fair">
      <DataTable
        loading={loading}
        rows={rounds}
        rowKey={(r) => r.id}
        columns={[
          { key: "dt", header: "Liquidação", render: (r) => <span className="font-mono text-xs">{r.settled_at}</span> },
          { key: "gm", header: "Jogo", render: (r) => `${r.game_name} (${r.game_code})` },
          { key: "wg", header: "Aposta (VCR)", render: (r) => <span className="font-mono">{r.wager_credits}</span> },
          { key: "py", header: "Retorno (VCR)", render: (r) => <span className="font-mono">{r.payout_credits}</span> },
          {
            key: "out",
            header: "Desfecho",
            render: (r) => (
              <Badge tone={r.outcome === "WIN" ? "success" : r.outcome === "LOSS" ? "danger" : "neutral"}>
                {r.outcome}
              </Badge>
            ),
          },
          {
            key: "hash",
            header: "Hash",
            render: (r) => <span className="font-mono text-xs">{r.provably_fair_hash.slice(0, 16)}…</span>,
          },
        ]}
      />
    </SectionPanel>
  );
}

export default function PlayerRoundsPage() {
  return <AppShell mode="player" title="Histórico de Rodadas">{() => <RoundsContent />}</AppShell>;
}
