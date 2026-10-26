"use client";

import { useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { DataSourceBadge, type DataSourceStatusKind } from "@/components/ui/DataSourceBadge";
import { DataTable } from "@/components/ui/DataTable";
import { AlertBanner, Badge, KpiCard, SectionPanel } from "@/components/ui/primitives";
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

interface FcWalletInfo {
  status: DataSourceStatusKind;
  dataOrigin: DataSourceStatusKind;
  wallet: {
    id: string;
    currency: string;
    available_balance: number;
    reserved_balance: number;
    posted_balance: number;
    status: string;
  } | null;
  detail: string;
}

interface FcEntryItem {
  id: number;
  transaction_type: string;
  direction: "DEBIT" | "CREDIT";
  amount: number;
  currency: string;
  balance_after: number;
  reference_id: string;
  created_at: string;
}

function WalletContent() {
  const [available, setAvailable] = useState(0);
  const [locked, setLocked] = useState(0);
  const [points, setPoints] = useState(0);
  const [txs, setTxs] = useState<LedgerTx[]>([]);
  const [grants, setGrants] = useState<RewardGrant[]>([]);
  const [fcWallet, setFcWallet] = useState<FcWalletInfo | null>(null);
  const [fcEntries, setFcEntries] = useState<FcEntryItem[]>([]);
  const [fcEntriesStatus, setFcEntriesStatus] = useState<DataSourceStatusKind>("DISCONNECTED");
  const [fcEntriesDetail, setFcEntriesDetail] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    Promise.all([
      apiFetch<{
        wallet?: { available_credits: number; locked_credits: number };
        rewardWallet?: { points_balance: number };
        financialCore?: FcWalletInfo;
      }>("/api/v1/pam/wallet"),
      apiFetch<{
        transactions: LedgerTx[];
        financialCore?: {
          status: DataSourceStatusKind;
          dataOrigin: DataSourceStatusKind;
          items: FcEntryItem[];
          detail: string;
        };
      }>("/api/v1/pam/transactions"),
      apiFetch<{ grants: RewardGrant[] }>("/api/v1/pam/rewards"),
    ])
      .then(([w, t, r]) => {
        setAvailable(w.wallet?.available_credits ?? 0);
        setLocked(w.wallet?.locked_credits ?? 0);
        setPoints(w.rewardWallet?.points_balance ?? 0);
        setFcWallet(w.financialCore ?? null);
        setTxs(t.transactions);
        setFcEntries(t.financialCore?.items ?? []);
        setFcEntriesStatus(t.financialCore?.dataOrigin ?? "DISCONNECTED");
        setFcEntriesDetail(t.financialCore?.detail ?? "");
        setGrants(r.grants);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <div className="space-y-6">
      <SectionPanel
        title="Carteira Real — Financial Core (FCRED)"
        subtitle="Saldo oficial consultado via BFF autenticado pelo seu userId de sessão"
        action={fcWallet ? <DataSourceBadge kind={fcWallet.dataOrigin} /> : null}
      >
        {fcWallet?.wallet ? (
          <div className="grid gap-4 sm:grid-cols-3">
            <KpiCard
              label={`Disponível (${fcWallet.wallet.currency})`}
              value={`${fcWallet.wallet.available_balance} ${fcWallet.wallet.currency}`}
              hint={`Status: ${fcWallet.wallet.status}`}
            />
            <KpiCard
              label={`Reservado (${fcWallet.wallet.currency})`}
              value={`${fcWallet.wallet.reserved_balance} ${fcWallet.wallet.currency}`}
            />
            <KpiCard
              label={`Posted (${fcWallet.wallet.currency})`}
              value={`${fcWallet.wallet.posted_balance} ${fcWallet.wallet.currency}`}
            />
          </div>
        ) : fcWallet?.status === "CONNECTED" ? (
          <AlertBanner
            kind="info"
            title="Financial Core ONLINE · Carteira FCRED não provisionada"
            detail={
              fcWallet.detail ||
              "Serviço financeiro acessível, porém esta conta sintética ainda não possui carteira FCRED provisionada."
            }
          />
        ) : (
          <AlertBanner
            kind={fcWallet?.status === "DISCONNECTED" ? "warning" : "error"}
            title={`Financial Core ${fcWallet?.status ?? "DISCONNECTED"}`}
            detail={
              fcWallet?.detail ||
              "Financial Core local indisponível no momento. Nenhum saldo FCRED fictício é exibido."
            }
          />
        )}
      </SectionPanel>

      <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--muted-foreground)]">
        <span>Saldos experimentais PAM locais e pontos isolados abaixo:</span>
        <DataSourceBadge kind="SIMULATED_PAM_LOCAL" />
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <KpiCard label="Créditos Virtuais Disponíveis (PAM Local)" value={`${available} VCR`} hint="Simulado local · sem valor real" />
        <KpiCard label="Créditos Reservados (PAM Local)" value={`${locked} VCR`} hint="Reservas locais simuladas" />
        <KpiCard label="Pontos de Recompensa (Separado)" value={`${points} PTS`} hint="Não conversíveis em dinheiro ou VCR" />
      </div>

      <SectionPanel
        title="Extrato Financial Core (FCRED Real)"
        subtitle="Lançamentos consultados diretamente do Financial Core"
        action={<DataSourceBadge kind={fcEntriesStatus} />}
      >
        {fcEntriesStatus !== "LIVE_FINANCIAL_CORE" ? (
          <AlertBanner kind="warning" title={`Extrato Financial Core ${fcEntriesStatus}`} detail={fcEntriesDetail} />
        ) : (
          <DataTable
            caption="Extrato real FCRED do jogador"
            loading={loading}
            rows={fcEntries}
            rowKey={(r) => String(r.id)}
            columns={[
              { key: "dt", header: "Data", render: (r) => <span className="font-mono text-xs">{r.created_at}</span> },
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
        )}
      </SectionPanel>

      <SectionPanel
        title="Extrato da Carteira Virtual (PAM Local)"
        subtitle="Lançamentos locais simulados"
        action={<DataSourceBadge kind="SIMULATED_PAM_LOCAL" />}
      >
        <DataTable
          caption="Extrato local PAM"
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
          caption="Histórico de pontos de recompensa"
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
