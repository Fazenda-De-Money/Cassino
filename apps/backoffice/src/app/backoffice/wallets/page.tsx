"use client";

import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { DataSourceBadge, type DataSourceStatusKind } from "@/components/ui/DataSourceBadge";
import { DataTable } from "@/components/ui/DataTable";
import { AlertBanner, Badge, Button, Input, SectionPanel } from "@/components/ui/primitives";
import { ApiClientError, apiFetch } from "@/lib/client/api";

interface FinancialCoreWalletView {
  id: string;
  account_id: string;
  owner_id: string;
  owner_type: string;
  currency: string;
  available_balance: number;
  reserved_balance: number;
  posted_balance: number;
  version: number;
  status: string;
}

interface WalletRow {
  id: string;
  user_id: string;
  email: string;
  synthetic_handle: string;
  user_status: string;
  currency: string;
  available_credits: number;
  locked_credits: number;
  reward_points: number;
  updated_at: string;
  financialCoreStatus?: DataSourceStatusKind;
  financialCoreWallet?: FinancialCoreWalletView | null;
}

interface WalletsResponse {
  items: WalletRow[];
  total: number;
  localDataOrigin?: DataSourceStatusKind;
  financialCoreSummary?: {
    status: DataSourceStatusKind;
    dataOrigin: DataSourceStatusKind;
    detail: string;
  };
}

function WalletsContent() {
  const [rows, setRows] = useState<WalletRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [fcSummary, setFcSummary] = useState<WalletsResponse["financialCoreSummary"] | null>(null);

  const [lookupOwnerId, setLookupOwnerId] = useState("");
  const [lookupLoading, setLookupLoading] = useState(false);
  const [lookupResult, setLookupResult] = useState<FinancialCoreWalletView | null>(null);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const qs = new URLSearchParams({ page: String(page), pageSize: "20" });
      if (search.trim()) qs.set("search", search.trim());
      const res = await apiFetch<WalletsResponse>(`/api/v1/admin/wallets?${qs.toString()}`);
      setRows(res.items);
      setTotal(res.total);
      setFcSummary(res.financialCoreSummary ?? null);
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

  async function handleOwnerLookup(e: React.FormEvent) {
    e.preventDefault();
    const clean = lookupOwnerId.trim();
    if (!clean) return;
    setLookupLoading(true);
    setLookupError(null);
    setLookupResult(null);
    try {
      const res = await apiFetch<{ wallet: FinancialCoreWalletView }>(
        `/api/v1/admin/financial/owners/${encodeURIComponent(clean)}/wallet`,
      );
      setLookupResult(res.wallet);
    } catch (err) {
      setLookupError(err instanceof ApiClientError ? `${err.code}: ${err.message}` : "Falha na consulta ao Financial Core.");
    } finally {
      setLookupLoading(false);
    }
  }

  return (
    <div className="space-y-6">
      <SectionPanel
        title="Consulta Direta no Financial Core (Por owner_id)"
        subtitle="Leitura autenticada server-side via JWT HS256 / credencial administrativa (somente leitura)"
        action={fcSummary ? <DataSourceBadge kind={fcSummary.dataOrigin} /> : null}
      >
        {fcSummary && fcSummary.status !== "CONNECTED" && fcSummary.status !== "ONLINE" && fcSummary.status !== "DEGRADED" ? (
          <div className="mb-4">
            <AlertBanner
              kind={fcSummary.status === "DISCONNECTED" ? "warning" : "error"}
              title={`Financial Core ${fcSummary.status}`}
              detail={`${fcSummary.detail} Nenhum saldo FCRED artificial é exibido enquanto o serviço estiver fora.`}
            />
          </div>
        ) : null}

        <form onSubmit={handleOwnerLookup} className="flex flex-wrap items-end gap-3">
          <div className="w-80">
            <label htmlFor="fc-owner-id" className="mb-1 block text-xs font-medium text-[var(--muted-foreground)]">
              owner_id do usuário PAM
            </label>
            <Input
              id="fc-owner-id"
              placeholder="Ex.: usr_player_demo"
              value={lookupOwnerId}
              onChange={(e) => setLookupOwnerId(e.target.value)}
            />
          </div>
          <Button type="submit" disabled={lookupLoading || !lookupOwnerId.trim()}>
            {lookupLoading ? "Consultando..." : "Consultar Carteira FCRED"}
          </Button>
        </form>

        {lookupError ? (
          <div className="mt-4">
            <AlertBanner kind="warning" title="Consulta Financial Core não concluída" detail={lookupError} />
          </div>
        ) : null}

        {lookupResult ? (
          <div className="mt-4 grid gap-3 rounded-lg border bg-[var(--muted)]/40 p-4 text-xs sm:grid-cols-4">
            <div>
              <p className="text-[var(--muted-foreground)]">Wallet UUID</p>
              <p className="font-mono font-semibold">{lookupResult.id}</p>
            </div>
            <div>
              <p className="text-[var(--muted-foreground)]">Disponível ({lookupResult.currency})</p>
              <p className="font-mono text-sm font-semibold">{lookupResult.available_balance}</p>
            </div>
            <div>
              <p className="text-[var(--muted-foreground)]">Reservado / Posted</p>
              <p className="font-mono text-sm font-semibold">
                {lookupResult.reserved_balance} / {lookupResult.posted_balance}
              </p>
            </div>
            <div className="flex items-center justify-between gap-2">
              <DataSourceBadge kind="LIVE_FINANCIAL_CORE" />
              <Badge>{lookupResult.status}</Badge>
            </div>
          </div>
        ) : null}
      </SectionPanel>

      <SectionPanel
        title="Consulta de Carteiras Virtuais (Somente Leitura)"
        subtitle="Projeção local PAM (VCR/PTS) enriquecida quando o Financial Core (FCRED) está disponível"
        action={<DataSourceBadge kind="SIMULATED_PAM_LOCAL" />}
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
          <Button variant="secondary" onClick={load}>
            Atualizar
          </Button>
        </div>
        <DataTable
          caption="Carteiras PAM locais e status do Financial Core"
          loading={loading}
          error={error}
          rows={rows}
          total={total}
          page={page}
          pageSize={20}
          onPageChange={setPage}
          rowKey={(r) => r.id}
          columns={[
            {
              key: "u",
              header: "Conta",
              render: (r) => (
                <div>
                  <p className="font-mono text-xs">{r.email}</p>
                  <p className="font-mono text-[11px] text-[var(--muted-foreground)]">{r.user_id}</p>
                </div>
              ),
            },
            { key: "st", header: "Status", render: (r) => <Badge>{r.user_status}</Badge> },
            {
              key: "av",
              header: "PAM Local (VCR)",
              render: (r) => (
                <span className="font-mono">
                  {r.available_credits} disp. / {r.locked_credits} res.
                </span>
              ),
            },
            {
              key: "fc",
              header: "Financial Core (FCRED)",
              render: (r) =>
                r.financialCoreWallet ? (
                  <span className="font-mono">
                    {r.financialCoreWallet.available_balance} FCRED (res. {r.financialCoreWallet.reserved_balance})
                  </span>
                ) : (
                  <DataSourceBadge kind={r.financialCoreStatus ?? "DISCONNECTED"} />
                ),
            },
            { key: "pt", header: "Rewards (PTS)", render: (r) => <span className="font-mono">{r.reward_points} PTS</span> },
          ]}
        />
      </SectionPanel>
    </div>
  );
}

export default function BackofficeWalletsPage() {
  return <AppShell mode="backoffice" title="C. Consulta de Carteiras Virtuais">{() => <WalletsContent />}</AppShell>;
}
