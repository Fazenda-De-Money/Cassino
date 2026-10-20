"use client";

import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { DataTable } from "@/components/ui/DataTable";
import { Badge, Select, SectionPanel } from "@/components/ui/primitives";
import { ApiClientError, apiFetch } from "@/lib/client/api";

interface AdminRoundRow {
  id: string;
  email: string;
  game_code: string;
  game_name: string;
  wager_credits: number;
  payout_credits: number;
  outcome: string;
  provably_fair_hash: string;
  settled_at: string;
}

function RoundsContent() {
  const [rows, setRows] = useState<AdminRoundRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [outcome, setOutcome] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ page: String(page), pageSize: "20" });
      if (outcome) qs.set("outcome", outcome);
      const res = await apiFetch<{ items: AdminRoundRow[]; total: number }>(`/api/v1/admin/rounds?${qs.toString()}`);
      setRows(res.items);
      setTotal(res.total);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Erro ao carregar rodadas.");
    } finally {
      setLoading(false);
    }
  }, [page, outcome]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  return (
    <SectionPanel
      title="Histórico de Rodadas (Imutável)"
      subtitle="Resultados liquidados são protegidos por API e triggers de banco contra alteração administrativa."
    >
      <div className="mb-4 max-w-xs">
        <Select
          aria-label="Filtrar por desfecho"
          value={outcome}
          onChange={(e) => {
            setPage(1);
            setOutcome(e.target.value);
          }}
        >
          <option value="">Todos os desfechos</option>
          <option value="WIN">WIN</option>
          <option value="LOSS">LOSS</option>
          <option value="DRAW">DRAW</option>
        </Select>
      </div>
      <DataTable
        loading={loading}
        error={error}
        rows={rows}
        total={total}
        page={page}
        pageSize={20}
        onPageChange={setPage}
        rowKey={(r) => r.id}
        columns={[
          { key: "dt", header: "Liquidação", render: (r) => <span className="font-mono text-xs">{r.settled_at}</span> },
          { key: "em", header: "Jogador", render: (r) => <span className="font-mono text-xs">{r.email}</span> },
          { key: "gm", header: "Jogo", render: (r) => `${r.game_name} (${r.game_code})` },
          { key: "wg", header: "Aposta", render: (r) => <span className="font-mono">{r.wager_credits} VCR</span> },
          { key: "py", header: "Retorno", render: (r) => <span className="font-mono">{r.payout_credits} VCR</span> },
          {
            key: "out",
            header: "Desfecho",
            render: (r) => <Badge tone={r.outcome === "WIN" ? "success" : "neutral"}>{r.outcome}</Badge>,
          },
        ]}
      />
    </SectionPanel>
  );
}

export default function BackofficeRoundsPage() {
  return <AppShell mode="backoffice" title="E. Histórico de Rodadas">{() => <RoundsContent />}</AppShell>;
}
