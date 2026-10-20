"use client";

import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { DataTable } from "@/components/ui/DataTable";
import { Badge, Select, SectionPanel } from "@/components/ui/primitives";
import { ApiClientError, apiFetch } from "@/lib/client/api";

interface TxRow {
  id: string;
  email: string;
  entry_type: string;
  amount_credits: number;
  balance_after: number;
  status: string;
  reference_id: string;
  created_at: string;
}

function TransactionsContent() {
  const [rows, setRows] = useState<TxRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [entryType, setEntryType] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ page: String(page), pageSize: "20" });
      if (entryType) qs.set("entryType", entryType);
      const res = await apiFetch<{ items: TxRow[]; total: number }>(`/api/v1/admin/transactions?${qs.toString()}`);
      setRows(res.items);
      setTotal(res.total);
    } catch (err) {
      setError(err instanceof ApiClientError ? err.message : "Erro ao carregar transações.");
    } finally {
      setLoading(false);
    }
  }, [page, entryType]);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  return (
    <SectionPanel
      title="Histórico de Transações (Ledger Imutável)"
      subtitle="Lançamentos confirmados não podem ser editados ou excluídos pelo back-office."
    >
      <div className="mb-4 max-w-xs">
        <Select
          aria-label="Filtrar por tipo de lançamento"
          value={entryType}
          onChange={(e) => {
            setPage(1);
            setEntryType(e.target.value);
          }}
        >
          <option value="">Todos os tipos</option>
          <option value="CREDIT_GRANT_LAB">CREDIT_GRANT_LAB</option>
          <option value="WAGER_DEBIT">WAGER_DEBIT</option>
          <option value="PAYOUT_CREDIT">PAYOUT_CREDIT</option>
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
          { key: "dt", header: "Data", render: (r) => <span className="font-mono text-xs">{r.created_at}</span> },
          { key: "em", header: "Conta", render: (r) => <span className="font-mono text-xs">{r.email}</span> },
          { key: "tp", header: "Tipo", render: (r) => <Badge tone="info">{r.entry_type}</Badge> },
          { key: "am", header: "Valor", render: (r) => <span className="font-mono">{r.amount_credits} VCR</span> },
          { key: "af", header: "Saldo Após", render: (r) => <span className="font-mono">{r.balance_after} VCR</span> },
          { key: "st", header: "Estado", render: (r) => <Badge tone="success">{r.status}</Badge> },
        ]}
      />
    </SectionPanel>
  );
}

export default function BackofficeTransactionsPage() {
  return <AppShell mode="backoffice" title="D. Histórico de Transações">{() => <TransactionsContent />}</AppShell>;
}
