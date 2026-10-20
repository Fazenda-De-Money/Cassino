"use client";

import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { DataSourceBadge } from "@/components/ui/DataSourceBadge";
import { DataTable } from "@/components/ui/DataTable";
import { AlertBanner, Badge, Button, Input, Select, SectionPanel } from "@/components/ui/primitives";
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

interface FcEntryItem {
  id: number;
  entry_uid: string;
  transaction_id: string;
  transaction_type: string;
  reference_id: string;
  description: string;
  direction: "DEBIT" | "CREDIT";
  amount: number;
  currency: string;
  balance_after: number;
  created_at: string;
}

function TransactionsContent() {
  const [rows, setRows] = useState<TxRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [entryType, setEntryType] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [lookupKind, setLookupKind] = useState<"wallet" | "transaction" | "reservation">("wallet");
  const [lookupId, setLookupId] = useState("");
  const [fcCursor, setFcCursor] = useState("");
  const [fcLoading, setFcLoading] = useState(false);
  const [fcError, setFcError] = useState<string | null>(null);
  const [fcEntries, setFcEntries] = useState<FcEntryItem[]>([]);
  const [fcNextCursor, setFcNextCursor] = useState<number | null>(null);
  const [fcDetailJson, setFcDetailJson] = useState<unknown | null>(null);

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

  async function runFinancialLookup(cursorOverride?: number) {
    const clean = lookupId.trim();
    if (!clean) return;
    setFcLoading(true);
    setFcError(null);
    setFcDetailJson(null);
    try {
      if (lookupKind === "wallet") {
        const qs = new URLSearchParams({ limit: "20" });
        const effectiveCursor = cursorOverride ?? (fcCursor.trim() ? Number(fcCursor.trim()) : 0);
        if (effectiveCursor > 0) qs.set("cursor", String(effectiveCursor));
        const res = await apiFetch<{ items: FcEntryItem[]; next_cursor?: number | null }>(
          `/api/v1/admin/financial/wallets/${encodeURIComponent(clean)}/entries?${qs.toString()}`,
        );
        setFcEntries(res.items);
        setFcNextCursor(res.next_cursor ?? null);
      } else if (lookupKind === "transaction") {
        const res = await apiFetch<{ transaction: unknown }>(
          `/api/v1/admin/financial/transactions/${encodeURIComponent(clean)}`,
        );
        setFcEntries([]);
        setFcDetailJson(res.transaction);
      } else {
        const res = await apiFetch<{ reservation: unknown }>(
          `/api/v1/admin/financial/reservations/${encodeURIComponent(clean)}`,
        );
        setFcEntries([]);
        setFcDetailJson(res.reservation);
      }
    } catch (err) {
      setFcEntries([]);
      setFcError(err instanceof ApiClientError ? `${err.code}: ${err.message}` : "Financial Core indisponível.");
    } finally {
      setFcLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <SectionPanel
        title="Consulta em Tempo Real ao Ledger Financial Core (FCRED)"
        subtitle="Suporta histórico paginado por cursor de wallet_id, transaction_id e reservation_id"
        action={<DataSourceBadge kind={fcError ? "DISCONNECTED" : fcEntries.length || fcDetailJson ? "LIVE_FINANCIAL_CORE" : "HYBRID_PAM_PLUS_FINANCIAL_CORE"} />}
      >
        <div className="flex flex-wrap items-end gap-3">
          <div className="w-52">
            <label htmlFor="fc-lookup-kind" className="mb-1 block text-xs font-medium text-[var(--muted-foreground)]">
              Tipo de consulta
            </label>
            <Select
              id="fc-lookup-kind"
              value={lookupKind}
              onChange={(e) => setLookupKind(e.target.value as "wallet" | "transaction" | "reservation")}
            >
              <option value="wallet">Entradas por wallet_id</option>
              <option value="transaction">Transação por transaction_id</option>
              <option value="reservation">Reserva por reservation_id</option>
            </Select>
          </div>
          <div className="min-w-72 flex-1">
            <label htmlFor="fc-lookup-id" className="mb-1 block text-xs font-medium text-[var(--muted-foreground)]">
              UUID do recurso
            </label>
            <Input
              id="fc-lookup-id"
              placeholder="Ex.: 11111111-1111-4111-8111-111111111111"
              value={lookupId}
              onChange={(e) => setLookupId(e.target.value)}
            />
          </div>
          {lookupKind === "wallet" ? (
            <div className="w-36">
              <label htmlFor="fc-cursor" className="mb-1 block text-xs font-medium text-[var(--muted-foreground)]">
                Cursor (opcional)
              </label>
              <Input id="fc-cursor" placeholder="ID cursor" value={fcCursor} onChange={(e) => setFcCursor(e.target.value)} />
            </div>
          ) : null}
          <Button onClick={() => void runFinancialLookup()} disabled={fcLoading || !lookupId.trim()}>
            {fcLoading ? "Consultando..." : "Consultar Core"}
          </Button>
        </div>

        {fcError ? (
          <div className="mt-4">
            <AlertBanner kind="warning" title="Financial Core indisponível ou registro ausente" detail={fcError} />
          </div>
        ) : null}

        {fcEntries.length > 0 ? (
          <div className="mt-4 space-y-3">
            <DataTable
              caption="Entradas reais consultadas do Financial Core"
              rows={fcEntries}
              rowKey={(r) => String(r.id)}
              columns={[
                { key: "id", header: "Cursor #", render: (r) => <span className="font-mono text-xs">{r.id}</span> },
                { key: "tp", header: "Tipo", render: (r) => <Badge tone="info">{r.transaction_type}</Badge> },
                {
                  key: "dir",
                  header: "Direção",
                  render: (r) => <Badge tone={r.direction === "CREDIT" ? "success" : "warning"}>{r.direction}</Badge>,
                },
                { key: "am", header: "Valor", render: (r) => <span className="font-mono">{r.amount} {r.currency}</span> },
                { key: "bal", header: "Saldo Após", render: (r) => <span className="font-mono">{r.balance_after}</span> },
                { key: "ref", header: "Referência", render: (r) => <span className="font-mono text-xs">{r.reference_id}</span> },
              ]}
            />
            {fcNextCursor ? (
              <Button variant="secondary" onClick={() => void runFinancialLookup(fcNextCursor)}>
                Carregar próximo cursor ({fcNextCursor})
              </Button>
            ) : null}
          </div>
        ) : null}

        {fcDetailJson ? (
          <pre className="mt-4 overflow-x-auto rounded-lg border bg-[var(--muted)] p-3 font-mono text-xs">
            {JSON.stringify(fcDetailJson, null, 2)}
          </pre>
        ) : null}
      </SectionPanel>

      <SectionPanel
        title="Histórico de Transações (Ledger Imutável)"
        subtitle="Lançamentos locais do PAM (VCR) não podem ser editados ou excluídos pelo back-office."
        action={<DataSourceBadge kind="SIMULATED_PAM_LOCAL" />}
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
          caption="Histórico local de lançamentos PAM"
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
    </div>
  );
}

export default function BackofficeTransactionsPage() {
  return <AppShell mode="backoffice" title="D. Histórico de Transações">{() => <TransactionsContent />}</AppShell>;
}
