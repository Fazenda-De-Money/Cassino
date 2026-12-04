"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AccountShell } from "@/components/account/AccountShell";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { CheckboxField, Input, PasswordInput, Select } from "@/components/ui/FormFields";
import { Modal } from "@/components/ui/Modal";
import { Skeleton } from "@/components/ui/Skeleton";
import { ApiClientError, playerFetch } from "@/lib/client/api";
import { useUiStore, type PreferredLocale } from "@/stores/ui-store";

interface PrivacyData {
  marketing_opt_in: number;
  analytics_opt_in: number;
  personalized_offers_opt_in: number;
  session_anomaly_alerts: number;
}

interface LimitsData {
  daily_credit_limit: number;
  weekly_credit_limit: number;
  monthly_credit_limit: number;
  session_minutes_limit: number;
  reality_check_minutes: number;
}

export default function SettingsPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const theme = useUiStore((s) => s.theme);
  const setTheme = useUiStore((s) => s.setTheme);
  const reducedMotion = useUiStore((s) => s.prefersReducedMotionOverride);
  const setReducedMotion = useUiStore((s) => s.setReducedMotionOverride);
  const soundEnabled = useUiStore((s) => s.soundEnabled);
  const setSoundEnabled = useUiStore((s) => s.setSoundEnabled);
  const preferredLocale = useUiStore((s) => s.preferredLocale);
  const setPreferredLocale = useUiStore((s) => s.setPreferredLocale);
  const pushToast = useUiStore((s) => s.pushToast);

  const privacyQuery = useQuery({
    queryKey: ["pam", "privacy"],
    queryFn: () => playerFetch<{ privacy: PrivacyData }>("/api/pam/privacy"),
    retry: false,
  });

  const limitsQuery = useQuery({
    queryKey: ["pam", "limits"],
    queryFn: () => playerFetch<{ limits: LimitsData }>("/api/pam/limits"),
    retry: false,
  });

  const [limitsDraft, setLimitsDraft] = useState<Partial<Record<keyof LimitsData, string>>>({});
  const [modalKind, setModalKind] = useState<"suspend" | "exclude" | "close" | null>(null);
  const [actionDays, setActionDays] = useState("30");
  const [actionReason, setActionReason] = useState("Pausa solicitada no laboratório experimental.");
  const [currentPassword, setCurrentPassword] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const isAuthError =
    privacyQuery.error instanceof ApiClientError &&
    (privacyQuery.error.status === 401 || privacyQuery.error.status === 403);
  const privacy = privacyQuery.data?.privacy;
  const limits = limitsQuery.data?.limits;

  async function togglePrivacy(
    field: "marketingOptIn" | "analyticsOptIn" | "personalizedOffersOptIn" | "sessionAnomalyAlerts",
    nextValue: boolean,
  ) {
    try {
      await playerFetch("/api/pam/privacy", {
        method: "PATCH",
        body: JSON.stringify({ [field]: nextValue }),
      });
      await queryClient.invalidateQueries({ queryKey: ["pam", "privacy"] });
      pushToast({ kind: "success", title: "Privacidade atualizada no PAM" });
    } catch (err) {
      pushToast({
        kind: "error",
        title: "Falha ao atualizar privacidade",
        detail: err instanceof Error ? err.message : undefined,
      });
    }
  }

  async function saveLimits(e: FormEvent) {
    e.preventDefault();
    if (!limits || busy) return;
    setBusy(true);
    try {
      await playerFetch("/api/pam/limits", {
        method: "PATCH",
        body: JSON.stringify({
          dailyCreditLimit: Number(limitsDraft.daily_credit_limit ?? limits.daily_credit_limit),
          weeklyCreditLimit: Number(limitsDraft.weekly_credit_limit ?? limits.weekly_credit_limit),
          monthlyCreditLimit: Number(limitsDraft.monthly_credit_limit ?? limits.monthly_credit_limit),
          sessionMinutesLimit: Number(limitsDraft.session_minutes_limit ?? limits.session_minutes_limit),
          realityCheckMinutes: Number(limitsDraft.reality_check_minutes ?? limits.reality_check_minutes),
        }),
      });
      setLimitsDraft({});
      await queryClient.invalidateQueries({ queryKey: ["pam", "limits"] });
      pushToast({ kind: "success", title: "Limites salvos no PAM" });
    } catch (err) {
      pushToast({
        kind: "error",
        title: "Limites inválidos",
        detail: err instanceof Error ? err.message : undefined,
      });
    } finally {
      setBusy(false);
    }
  }

  async function executeAccountControl() {
    if (!modalKind || busy) return;
    setBusy(true);
    setActionError(null);
    try {
      if (modalKind === "suspend") {
        await playerFetch("/api/pam/voluntary-suspension", {
          method: "POST",
          body: JSON.stringify({ days: Number(actionDays), reason: actionReason.trim() }),
        });
      } else if (modalKind === "exclude") {
        await playerFetch("/api/pam/self-exclusion", {
          method: "POST",
          body: JSON.stringify({ days: Number(actionDays), reason: actionReason.trim() }),
        });
      } else {
        await playerFetch("/api/pam/close-account", {
          method: "POST",
          body: JSON.stringify({ currentPassword, reason: actionReason.trim() }),
        });
      }
      setModalKind(null);
      await queryClient.invalidateQueries({ queryKey: ["auth", "me"] });
      pushToast({ kind: "warning", title: "Estado restritivo aplicado no PAM" });
      router.push("/login");
    } catch (err) {
      setActionError(err instanceof ApiClientError ? err.message : "Falha ao concluir operação.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <AccountShell
      activeTab="settings"
      title="Minha Conta · Preferências e Limites"
      subtitle="Tema visual, idioma, acessibilidade, privacidade e limites sintéticos FCRED sem alterar probabilidades."
    >
      <div className="space-y-6">
        <Card>
          <CardHeader
            title="Preferências de Experiência"
            subtitle="Preferências locais de exibição e conforto visual; não alteram modelos matemáticos."
          />
          <div className="grid gap-4 md:grid-cols-2">
            <div className="space-y-2">
              <p className="text-sm font-semibold text-[var(--foreground)]">Tema da interface</p>
              <div className="flex gap-2">
                <Button
                  variant={theme === "dark" ? "primary" : "secondary"}
                  aria-pressed={theme === "dark"}
                  onClick={() => setTheme("dark")}
                  className="flex-1"
                >
                  Escuro Esmeralda
                </Button>
                <Button
                  variant={theme === "light" ? "primary" : "secondary"}
                  aria-pressed={theme === "light"}
                  onClick={() => setTheme("light")}
                  className="flex-1"
                >
                  Claro Acessível
                </Button>
              </div>
            </div>

            <Select
              label="Idioma preferido"
              value={preferredLocale}
              onChange={(e) => setPreferredLocale(e.target.value as PreferredLocale)}
            >
              <option value="pt-BR">Português (Brasil)</option>
              <option value="en-US">English (US)</option>
            </Select>

            <CheckboxField
              label="Som do palco ativado (desligado por padrão)"
              checked={soundEnabled}
              onChange={(e) => setSoundEnabled(e.target.checked)}
            />
            <CheckboxField
              label="Reduzir movimento e animações não essenciais"
              checked={reducedMotion}
              onChange={(e) => setReducedMotion(e.target.checked)}
            />
          </div>
        </Card>

        {privacyQuery.isLoading || limitsQuery.isLoading ? (
          <Skeleton className="h-56 rounded-xl" />
        ) : isAuthError ? (
          <EmptyState
            title="Sessão necessária para controles PAM"
            description="Entre para ajustar configurações de privacidade, limites FCRED e proteção voluntária."
            action={
              <Link
                href="/login?next=/settings"
                className="inline-flex min-h-11 items-center rounded-md bg-[var(--primary)] px-4 text-sm font-bold text-[var(--primary-foreground)] hover:bg-[var(--primary-hover)]"
              >
                Entrar na conta
              </Link>
            }
          />
        ) : privacy && limits ? (
          <>
            <Card>
              <CardHeader title="Privacidade no PAM" subtitle="Consentimentos granulares vinculados à sua conta." />
              <div className="grid gap-3 md:grid-cols-2">
                {[
                  { key: "analyticsOptIn" as const, label: "Telemetria experimental anônima", val: Boolean(privacy.analytics_opt_in) },
                  { key: "sessionAnomalyAlerts" as const, label: "Alertas de anomalia de sessão", val: Boolean(privacy.session_anomaly_alerts) },
                  { key: "marketingOptIn" as const, label: "Comunicações experimentais", val: Boolean(privacy.marketing_opt_in) },
                  { key: "personalizedOffersOptIn" as const, label: "Preferências personalizadas", val: Boolean(privacy.personalized_offers_opt_in) },
                ].map((item) => (
                  <CheckboxField
                    key={item.key}
                    label={item.label}
                    checked={item.val}
                    onChange={() => void togglePrivacy(item.key, !item.val)}
                  />
                ))}
              </div>
            </Card>

            <Card>
              <CardHeader title="Limites de Utilização (FCRED)" subtitle="Limites diários, semanais, mensais e duração máxima de sessão." />
              <form onSubmit={saveLimits} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <Input label="Limite diário (FCRED)" type="number" min={10} max={100000} value={limitsDraft.daily_credit_limit ?? String(limits.daily_credit_limit)} onChange={(e) => setLimitsDraft((d) => ({ ...d, daily_credit_limit: e.target.value }))} />
                <Input label="Limite semanal (FCRED)" type="number" min={10} max={500000} value={limitsDraft.weekly_credit_limit ?? String(limits.weekly_credit_limit)} onChange={(e) => setLimitsDraft((d) => ({ ...d, weekly_credit_limit: e.target.value }))} />
                <Input label="Limite mensal (FCRED)" type="number" min={10} max={2000000} value={limitsDraft.monthly_credit_limit ?? String(limits.monthly_credit_limit)} onChange={(e) => setLimitsDraft((d) => ({ ...d, monthly_credit_limit: e.target.value }))} />
                <Input label="Tempo máximo sessão (min)" type="number" min={15} max={480} value={limitsDraft.session_minutes_limit ?? String(limits.session_minutes_limit)} onChange={(e) => setLimitsDraft((d) => ({ ...d, session_minutes_limit: e.target.value }))} />
                <Input label="Lembrete de realidade (min)" type="number" min={5} max={120} value={limitsDraft.reality_check_minutes ?? String(limits.reality_check_minutes)} onChange={(e) => setLimitsDraft((d) => ({ ...d, reality_check_minutes: e.target.value }))} />
                <div className="flex items-end">
                  <Button type="submit" loading={busy} className="w-full">
                    Salvar limites
                  </Button>
                </div>
              </form>
            </Card>

            <Card>
              <CardHeader title="Proteção Voluntária e Encerramento" subtitle="Ações imediatas com revogação obrigatória da sessão no PAM." />
              <div className="flex flex-wrap gap-3">
                <Button variant="secondary" onClick={() => { setActionDays("7"); setActionError(null); setModalKind("suspend"); }}>Suspensão voluntária</Button>
                <Button variant="destructive" onClick={() => { setActionDays("30"); setActionError(null); setModalKind("exclude"); }}>Autoexclusão</Button>
                <Button variant="destructive" onClick={() => { setActionError(null); setModalKind("close"); }}>Encerrar conta</Button>
              </div>
            </Card>
          </>
        ) : null}

        <Modal
          open={modalKind !== null}
          title={modalKind === "suspend" ? "Confirmar suspensão voluntária" : modalKind === "exclude" ? "Confirmar autoexclusão" : "Confirmar encerramento da conta"}
          description="A sessão será encerrada imediatamente após confirmação no PAM."
          onClose={() => setModalKind(null)}
          footer={
            <>
              <Button variant="secondary" onClick={() => setModalKind(null)}>Cancelar</Button>
              <Button variant="destructive" loading={busy} onClick={() => void executeAccountControl()}>Confirmar ação</Button>
            </>
          }
        >
          <div className="space-y-4">
            {actionError ? <AlertBanner kind="error" title="Não foi possível concluir" detail={actionError} /> : null}
            {modalKind === "close" ? (
              <PasswordInput label="Senha atual" value={currentPassword} onChange={(e) => setCurrentPassword(e.target.value)} required />
            ) : (
              <Input label={modalKind === "suspend" ? "Duração em dias (1 a 90)" : "Duração em dias (30 a 1825)"} type="number" value={actionDays} onChange={(e) => setActionDays(e.target.value)} required />
            )}
            <Input label="Justificativa" value={actionReason} onChange={(e) => setActionReason(e.target.value)} required />
          </div>
        </Modal>
      </div>
    </AccountShell>
  );
}
