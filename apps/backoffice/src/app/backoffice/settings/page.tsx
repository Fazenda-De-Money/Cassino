"use client";

import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { useToast } from "@/components/providers/ToastProvider";
import { WebAuthnSecurityPanel } from "@/components/settings/WebAuthnSecurityPanel";
import { ConfirmActionModal } from "@/components/ui/ConfirmActionModal";
import { DataTable } from "@/components/ui/DataTable";
import { Button, Input, SectionPanel } from "@/components/ui/primitives";
import { ApiClientError, apiFetch } from "@/lib/client/api";
import type { AuthenticatedActor } from "@/lib/types";

interface SettingRow {
  key: string;
  value: string;
  description: string;
  updated_by: string | null;
  updated_at: string;
}

function SettingsContent({ actor }: { actor: AuthenticatedActor }) {
  const { pushToast } = useToast();
  const [rows, setRows] = useState<SettingRow[]>([]);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [pendingKey, setPendingKey] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const canWrite = actor.permissions.includes("admin:settings:write");

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiFetch<{ items: SettingRow[] }>("/api/v1/admin/settings");
      setRows(res.items);
      setDrafts(Object.fromEntries(res.items.map((i) => [i.key, i.value])));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  async function submitChange(justification: string) {
    if (!pendingKey) return;
    try {
      await apiFetch("/api/v1/admin/settings", {
        method: "PATCH",
        body: JSON.stringify({ key: pendingKey, value: drafts[pendingKey], justification }),
      });
      pushToast({ kind: "success", title: "Alteração enviada para aprovação Maker-Checker" });
      setPendingKey(null);
    } catch (err) {
      pushToast({ kind: "error", title: err instanceof ApiClientError ? err.message : "Erro" });
    }
  }

  return (
    <div className="space-y-6">
      <SectionPanel
        title="Configurações do Ambiente Experimental"
        subtitle="Parâmetros de sessão, força bruta e políticas de laboratório (alteração via Maker-Checker)"
      >
      <DataTable
        loading={loading}
        rows={rows}
        rowKey={(r) => r.key}
        columns={[
          { key: "k", header: "Chave", render: (r) => <span className="font-mono text-xs font-semibold">{r.key}</span> },
          { key: "d", header: "Descrição", render: (r) => <span className="text-xs">{r.description}</span> },
          {
            key: "v",
            header: "Valor",
            render: (r) => (
              <Input
                aria-label={`Valor de ${r.key}`}
                disabled={!canWrite}
                value={drafts[r.key] ?? r.value}
                onChange={(e) => setDrafts((prev) => ({ ...prev, [r.key]: e.target.value }))}
              />
            ),
          },
          {
            key: "act",
            header: "Ação",
            render: (r) =>
              canWrite ? (
                <Button variant="secondary" onClick={() => setPendingKey(r.key)}>Solicitar Alteração (MC)</Button>
              ) : (
                <span className="text-xs text-[var(--muted-foreground)]">Somente leitura</span>
              ),
          },
        ]}
      />

        <ConfirmActionModal
          open={pendingKey !== null}
          title={`Alterar configuração: ${pendingKey}`}
          description={`Novo valor proposto: ${pendingKey ? drafts[pendingKey] : ""}. Requer aprovação de um 2º operador.`}
          onCancel={() => setPendingKey(null)}
          onConfirm={submitChange}
        />
      </SectionPanel>
      <WebAuthnSecurityPanel />
    </div>
  );
}

export default function BackofficeSettingsPage() {
  return <AppShell mode="backoffice" title="K. Configurações do Ambiente Experimental">{(actor) => <SettingsContent actor={actor} />}</AppShell>;
}
