"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { PlayerShell } from "@/components/layout/PlayerShell";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { DataTable } from "@/components/ui/DataTable";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input, Select } from "@/components/ui/FormFields";
import { Skeleton } from "@/components/ui/Skeleton";
import { ApiClientError, playerFetch } from "@/lib/client/api";
import { formatDateTimePtBr } from "@/lib/format/fcred";
import { useUiStore } from "@/stores/ui-store";

interface ProfileRecord {
  id: string;
  email: string;
  synthetic_handle: string;
  display_name: string;
  role: string;
  status: string;
  declared_birth_year: number;
  region_code: string;
  locale: string;
  timezone: string;
  mfa_enabled: number;
}

interface ActivityRecord {
  id: string;
  created_at: string;
  action: string;
  resource_type: string;
  outcome: string;
}

export default function ProfilePage() {
  const queryClient = useQueryClient();
  const pushToast = useUiStore((s) => s.pushToast);

  const profileQuery = useQuery({
    queryKey: ["pam", "profile"],
    queryFn: () => playerFetch<{ profile: ProfileRecord }>("/api/pam/profile"),
    retry: false,
  });

  const activityQuery = useQuery({
    queryKey: ["pam", "activity"],
    queryFn: () => playerFetch<{ activity: ActivityRecord[] }>("/api/pam/activity"),
    retry: false,
  });

  const [draft, setDraft] = useState<{ displayName?: string; locale?: string; regionCode?: string; timezone?: string }>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const profile = profileQuery.data?.profile;
  const isAuthError = profileQuery.error instanceof ApiClientError && (profileQuery.error.status === 401 || profileQuery.error.status === 403);

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!profile) return;
    setSaving(true);
    setSaveError(null);
    try {
      await playerFetch("/api/pam/profile", {
        method: "PATCH",
        body: JSON.stringify({
          displayName: (draft.displayName ?? profile.display_name).trim(),
          locale: draft.locale ?? profile.locale,
          regionCode: (draft.regionCode ?? profile.region_code).trim(),
          timezone: (draft.timezone ?? profile.timezone).trim(),
        }),
      });
      setDraft({});
      await queryClient.invalidateQueries({ queryKey: ["pam", "profile"] });
      await queryClient.invalidateQueries({ queryKey: ["auth", "me"] });
      pushToast({ kind: "success", title: "Perfil sintético atualizado no PAM" });
    } catch (err) {
      setSaveError(err instanceof ApiClientError ? err.message : "Erro ao salvar perfil.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <PlayerShell title="Perfil do Participante" subtitle="Cadastro sintético e trilha recente de atividade vinculada ao PAM.">
      <div className="space-y-6">
        {profileQuery.isLoading ? (
          <Skeleton className="h-48" />
        ) : isAuthError ? (
          <EmptyState
            title="Autenticação necessária"
            description={(profileQuery.error as ApiClientError).message}
            action={
              <Link
                href="/login"
                className="inline-flex min-h-11 items-center rounded-md bg-[var(--primary)] px-4 py-2 text-sm font-semibold text-[var(--primary-foreground)]"
              >
                Entrar no PAM
              </Link>
            }
          />
        ) : profile ? (
          <div className="space-y-6">
            <Card>
              <CardHeader
                title={profile.display_name}
                subtitle={`@${profile.synthetic_handle} · ${profile.email}`}
                action={<Badge tone={profile.status === "ACTIVE" ? "success" : "danger"}>{profile.status}</Badge>}
              />
              {saveError ? <AlertBanner kind="error" title="Falha ao salvar" detail={saveError} className="mb-4" /> : null}

              <form onSubmit={handleSave} className="grid gap-4 md:grid-cols-2">
                <Input
                  label="Nome de exibição"
                  value={draft.displayName ?? profile.display_name}
                  onChange={(e) => setDraft((d) => ({ ...d, displayName: e.target.value }))}
                  required
                  minLength={2}
                />
                <Select
                  label="Idioma da conta"
                  value={draft.locale ?? profile.locale}
                  onChange={(e) => setDraft((d) => ({ ...d, locale: e.target.value }))}
                >
                  <option value="pt-BR">pt-BR</option>
                  <option value="en-US">en-US</option>
                </Select>
                <Input
                  label="Região sintética"
                  value={draft.regionCode ?? profile.region_code}
                  onChange={(e) => setDraft((d) => ({ ...d, regionCode: e.target.value }))}
                  required
                />
                <Input
                  label="Fuso horário"
                  value={draft.timezone ?? profile.timezone}
                  onChange={(e) => setDraft((d) => ({ ...d, timezone: e.target.value }))}
                  required
                />
                <div className="md:col-span-2">
                  <Button type="submit" loading={saving}>
                    Salvar alterações no PAM
                  </Button>
                </div>
              </form>
            </Card>

            <Card>
              <CardHeader title="Histórico de Atividade Recente" subtitle="Últimos eventos auditáveis desta conta." />
              <DataTable
                caption="Histórico de atividade do participante"
                loading={activityQuery.isLoading}
                rows={activityQuery.data?.activity ?? []}
                rowKey={(r) => r.id}
                columns={[
                  { key: "act", header: "Ação", render: (r) => <span className="font-mono text-xs">{r.action}</span> },
                  { key: "res", header: "Recurso", render: (r) => <span>{r.resource_type}</span> },
                  {
                    key: "out",
                    header: "Resultado",
                    render: (r) => <Badge tone={r.outcome === "SUCCESS" ? "success" : "danger"}>{r.outcome}</Badge>,
                  },
                  {
                    key: "dt",
                    header: "Data",
                    render: (r) => <span className="text-xs text-[var(--muted-foreground)]">{formatDateTimePtBr(r.created_at)}</span>,
                  },
                ]}
              />
            </Card>
          </div>
        ) : null}
      </div>
    </PlayerShell>
  );
}
