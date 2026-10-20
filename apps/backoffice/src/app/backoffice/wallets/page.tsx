"use client";

import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { DataTable } from "@/components/ui/DataTable";
import { Badge, Button, Input, SectionPanel } from "@/components/ui/primitives";
import { ApiClientError, apiFetch } from "@/lib/client/api";

interface WalletRow {
  id: string;
  email: string;
  synthetic_handle: string;
  user_status: string;
  currency: string;
  available_credits: number;
  locked_credits: number;
  reward_points: number;
  updated_at: string;
}

function WalletsContent() {
  const [rows, setRows] = useState<WalletRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ page: String(page), pageSize: "20" });
      if (search.trim()) qs.set("search", search.trim());
      const res = await apiFetch<{ items: WalletRow[]; total: number }>(`/api/v1/admin/wallets?${qs.toString()}`);
      setRows(res.items);
      setTotal(res.total);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Erro ao consultar carteiras.");
    } finally {
      setLoading(false);
    }
  }, [page, search]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  return (
    <SectionPanel
      title="Consulta de Carteiras Virtuais (Somente Leitura)"
      subtitle="Créditos virtuais (VCR) separados dos pontos de recompensa (PTS)"
    >
      <div className="mb-4 flex flex-wrap gap-3">
        <div className="w-72">
          <Input
            placeholder="Filtrar por e-mail ou handle"
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
          />
        </div>
        <Button variant="secondary" onClick={load}>Atualizar</Button>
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
          { key: "u", header: "Conta", render: (r) => <span className="font-mono text-xs">{r.email}</span> },
          { key: "st", header: "Status", render: (r) => <Badge>{r.user_status}</Badge> },
          { key: "av", header: "Disponível (VCR)", render: (r) => <span className="font-mono">{r.available_credits}</span> },
          { key: "lk", header: "Reservado (VCR)", render: (r) => <span className="font-mono">{r.locked_credits}</span> },
          { key: "pt", header: "Rewards (PTS)", render: (r) => <span className="font-mono">{r.reward_points} PTS</span> },
        ]}
      />
    </SectionPanel>
  );
}

export default function BackofficeWalletsPage() {
  return <AppShell mode="backoffice" title="C. Consulta de Carteiras Virtuais">{() => <WalletsContent />}</AppShell>;
}
