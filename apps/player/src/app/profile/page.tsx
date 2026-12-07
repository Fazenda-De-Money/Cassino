"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { AccountShell } from "@/components/account/AccountShell";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Avatar, type AvatarStyle } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { DataTable } from "@/components/ui/DataTable";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input, Select } from "@/components/ui/FormFields";
import { Skeleton } from "@/components/ui/Skeleton";
import { ApiClientError, playerFetch } from "@/lib/client/api";
import { cn } from "@/lib/cn";
import { formatDateTimePtBr } from "@/lib/format/fcred";
import { useUiStore } from "@/stores/ui-store";

interface ProfileRecord {
  id: string;
  email: string;
  synthetic_handle: string;
  display_name: string;
  role: string;
  status: string;
  declared_birth_year: number | null;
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

const AVATAR_OPTIONS: ReadonlyArray<{ id: AvatarStyle; label: string }> = [
  { id: "initials", label: "Esmeralda Clássica" },
  { id: "emerald", label: "Emblema Esmeralda" },
  { id: "gold", label: "Selo Dourado" },
];

export default function ProfilePage() {
  const queryClient = useQueryClient();
  const pushToast = useUiStore((s) => s.pushToast);
  const avatarStyle = useUiStore((s) => s.avatarStyle);
  const setAvatarStyle = useUiStore((s) => s.setAvatarStyle);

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

  const [draft, setDraft] = useState<{
    displayName?: string;
    locale?: string;
    regionCode?: string;
    timezone?: string;
  }>({});
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState(false);

  const profile = profileQuery.data?.profile;
  const isAuthError =
    profileQuery.error instanceof ApiClientError &&
    (profileQuery.error.status === 401 || profileQuery.error.status === 403);
  const hasUnsavedChanges = Object.keys(draft).length > 0;

  async function handleSave(e: FormEvent) {
    e.preventDefault();
    if (!profile || saving) return;

    const nextDisplayName = (draft.displayName ?? profile.display_name).trim();
    if (nextDisplayName.length < 2) {
      setSaveError("O nome de exibição deve ter ao menos 2 caracteres.");
      return;
    }

    setSaving(true);
    setSaveError(null);
    setSavedNotice(false);
    try {
      await playerFetch("/api/pam/profile", {
        method: "PATCH",
        body: JSON.stringify({
          displayName: nextDisplayName,
          locale: draft.locale ?? profile.locale,
          regionCode: (draft.regionCode ?? profile.region_code).trim(),
          timezone: (draft.timezone ?? profile.timezone).trim(),
        }),
      });
      setDraft({});
      setSavedNotice(true);
      await queryClient.invalidateQueries({ queryKey: ["pam", "profile"] });
      await queryClient.invalidateQueries({ queryKey: ["auth", "me"] });
      pushToast({ kind: "success", title: "Perfil atualizado no PAM" });
    } catch (err) {
      setSaveError(err instanceof ApiClientError ? err.message : "Erro ao salvar perfil.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <AccountShell
      activeTab="profile"
      title="Minha Conta · Perfil"
      subtitle="Dados mínimos da própria conta, avatar local e registro recente sem privilégios administrativos."
    >
      {profileQuery.isLoading ? (
        <Skeleton className="h-64 rounded-xl" />
      ) : isAuthError ? (
        <EmptyState
          title="Autenticação necessária"
          description="Entre com sua conta sintética para visualizar e editar seus dados pessoais no PAM."
          action={
            <Link
              href="/login?next=/profile"
              className="inline-flex min-h-11 items-center rounded-md bg-[var(--primary)] px-4 text-sm font-bold text-[var(--primary-foreground)] hover:bg-[var(--primary-hover)]"
            >
              Entrar na conta
            </Link>
          }
        />
      ) : profile ? (
        <div className="space-y-6">
          <Card>
            <CardHeader
              title="Avatar e Identidade Local"
              subtitle={`@${profile.synthetic_handle} · Papel fixo: ${profile.role}`}
              action={hasUnsavedChanges ? <Badge tone="warning">Alterações não salvas</Badge> : undefined}
            />

            <div className="mb-5 flex flex-wrap gap-2.5" role="group" aria-label="Estilo de avatar local">
              {AVATAR_OPTIONS.map((opt) => {
                const selected = avatarStyle === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setAvatarStyle(opt.id)}
                    className={cn(
                      "inline-flex min-h-11 items-center gap-2.5 rounded-lg border px-3.5 py-2 text-sm font-semibold transition-colors duration-150",
                      selected
                        ? "border-[var(--primary)] bg-[var(--primary)]/10 text-[var(--foreground)]"
                        : "border-[var(--border)] bg-[var(--surface)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]",
                    )}
                  >
                    <Avatar name={profile.display_name} size="sm" variant={opt.id} />
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>

            {saveError ? <AlertBanner kind="error" title="Falha ao salvar perfil" detail={saveError} className="mb-4" /> : null}
            {savedNotice ? <AlertBanner kind="success" title="Perfil salvo com sucesso" className="mb-4" /> : null}

            <form onSubmit={handleSave} className="grid gap-4 md:grid-cols-2">
              <Input
                label="Nome de exibição"
                value={draft.displayName ?? profile.display_name}
                onChange={(e) => setDraft((d) => ({ ...d, displayName: e.target.value }))}
                required
                minLength={2}
              />
              <Input label="E-mail de teste (somente leitura)" value={profile.email} disabled readOnly />
              <Select
                label="Idioma da conta"
                value={draft.locale ?? profile.locale}
                onChange={(e) => setDraft((d) => ({ ...d, locale: e.target.value }))}
              >
                <option value="pt-BR">Português (Brasil)</option>
                <option value="en-US">English (US)</option>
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
              <div className="flex items-end gap-3">
                <Button type="submit" loading={saving}>
                  Salvar perfil
                </Button>
                {hasUnsavedChanges ? (
                  <Button variant="secondary" onClick={() => setDraft({})}>
                    Descartar
                  </Button>
                ) : null}
              </div>
            </form>
          </Card>

          <Card>
            <CardHeader title="Atividade Recente da Conta" subtitle="Registros restritos ao titular autenticado." />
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
    </AccountShell>
  );
}
