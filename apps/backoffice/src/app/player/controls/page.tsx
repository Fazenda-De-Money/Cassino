"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/layout/AppShell";
import { useToast } from "@/components/providers/ToastProvider";
import { ConfirmActionModal } from "@/components/ui/ConfirmActionModal";
import { AlertBanner, Button, Input, SectionPanel } from "@/components/ui/primitives";
import { ApiClientError, apiFetch } from "@/lib/client/api";

function ControlsContent() {
  const router = useRouter();
  const { pushToast } = useToast();

  const [privacy, setPrivacy] = useState({
    marketingOptIn: false,
    analyticsOptIn: true,
    personalizedOffersOptIn: false,
    sessionAnomalyAlerts: true,
  });

  const [limits, setLimits] = useState({
    dailyCreditLimit: 1000,
    weeklyCreditLimit: 5000,
    monthlyCreditLimit: 15000,
    sessionMinutesLimit: 120,
    realityCheckMinutes: 30,
    pendingEffectiveAt: null as string | null,
  });

  const [modalMode, setModalMode] = useState<null | "suspend" | "exclude" | "close">(null);
  const [closePassword, setClosePassword] = useState("");

  const load = useCallback(async () => {
    const [p, l] = await Promise.all([
      apiFetch<{ privacy: Record<string, number> }>("/api/v1/pam/privacy"),
      apiFetch<{ limits: Record<string, unknown> }>("/api/v1/pam/limits"),
    ]);
    setPrivacy({
      marketingOptIn: Boolean(p.privacy.marketing_opt_in),
      analyticsOptIn: Boolean(p.privacy.analytics_opt_in),
      personalizedOffersOptIn: Boolean(p.privacy.personalized_offers_opt_in),
      sessionAnomalyAlerts: Boolean(p.privacy.session_anomaly_alerts),
    });
    setLimits({
      dailyCreditLimit: Number(l.limits.daily_credit_limit),
      weeklyCreditLimit: Number(l.limits.weekly_credit_limit),
      monthlyCreditLimit: Number(l.limits.monthly_credit_limit),
      sessionMinutesLimit: Number(l.limits.session_minutes_limit),
      realityCheckMinutes: Number(l.limits.reality_check_minutes),
      pendingEffectiveAt: (l.limits.pending_effective_at as string | null) ?? null,
    });
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  async function savePrivacy(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch("/api/v1/pam/privacy", { method: "PATCH", body: JSON.stringify(privacy) });
      pushToast({ kind: "success", title: "Preferências de privacidade salvas" });
    } catch (err) {
      pushToast({ kind: "error", title: err instanceof ApiClientError ? err.message : "Erro" });
    }
  }

  async function saveLimits(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch("/api/v1/pam/limits", {
        method: "PATCH",
        body: JSON.stringify({
          dailyCreditLimit: limits.dailyCreditLimit,
          weeklyCreditLimit: limits.weeklyCreditLimit,
          monthlyCreditLimit: limits.monthlyCreditLimit,
          sessionMinutesLimit: limits.sessionMinutesLimit,
          realityCheckMinutes: limits.realityCheckMinutes,
        }),
      });
      pushToast({ kind: "success", title: "Limites atualizados" });
      load();
    } catch (err) {
      pushToast({ kind: "error", title: err instanceof ApiClientError ? err.message : "Erro nos limites" });
    }
  }

  async function confirmControlAction(justification: string) {
    try {
      if (modalMode === "suspend") {
        await apiFetch("/api/v1/pam/voluntary-suspension", {
          method: "POST",
          body: JSON.stringify({ days: 7, reason: justification }),
        });
      } else if (modalMode === "exclude") {
        await apiFetch("/api/v1/pam/self-exclusion", {
          method: "POST",
          body: JSON.stringify({ days: 90, reason: justification }),
        });
      } else if (modalMode === "close") {
        await apiFetch("/api/v1/pam/close-account", {
          method: "POST",
          body: JSON.stringify({ currentPassword: closePassword, reason: justification }),
        });
      }
      setModalMode(null);
      pushToast({ kind: "info", title: "Operação concluída e sessões encerradas" });
      router.replace("/login");
    } catch (err) {
      pushToast({ kind: "error", title: err instanceof ApiClientError ? err.message : "Erro na operação" });
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <SectionPanel title="Configurações de Privacidade (Privacy by Design)">
          <form onSubmit={savePrivacy} className="space-y-3 text-sm">
            <label className="flex min-h-11 items-center gap-3">
              <input
                type="checkbox"
                checked={privacy.marketingOptIn}
                onChange={(e) => setPrivacy((s) => ({ ...s, marketingOptIn: e.target.checked }))}
              />
              <span>Receber comunicações experimentais (opt-in explícito)</span>
            </label>
            <label className="flex min-h-11 items-center gap-3">
              <input
                type="checkbox"
                checked={privacy.analyticsOptIn}
                onChange={(e) => setPrivacy((s) => ({ ...s, analyticsOptIn: e.target.checked }))}
              />
              <span>Telemetria técnica anônima de sessão</span>
            </label>
            <label className="flex min-h-11 items-center gap-3">
              <input
                type="checkbox"
                checked={privacy.personalizedOffersOptIn}
                onChange={(e) => setPrivacy((s) => ({ ...s, personalizedOffersOptIn: e.target.checked }))}
              />
              <span>Elegibilidade para campanhas educativas não monetárias</span>
            </label>
            <label className="flex min-h-11 items-center gap-3">
              <input
                type="checkbox"
                checked={privacy.sessionAnomalyAlerts}
                onChange={(e) => setPrivacy((s) => ({ ...s, sessionAnomalyAlerts: e.target.checked }))}
              />
              <span>Alertas imediatos de anomalia de sessão</span>
            </label>
            <Button type="submit">Salvar Privacidade</Button>
          </form>
        </SectionPanel>

        <SectionPanel
          title="Limites de Utilização"
          subtitle="Reduções são imediatas; aumentos entram em carência (cooling-off) de 24h."
        >
          {limits.pendingEffectiveAt ? (
            <div className="mb-3">
              <AlertBanner
                kind="warning"
                title="Aumento de limite em período de carência"
                detail={`Efetivação prevista: ${limits.pendingEffectiveAt}`}
              />
            </div>
          ) : null}
          <form onSubmit={saveLimits} className="grid grid-cols-2 gap-3 text-xs">
            <div>
              <label className="mb-1 block font-medium">Limite diário (VCR)</label>
              <Input
                type="number"
                value={limits.dailyCreditLimit}
                onChange={(e) => setLimits((s) => ({ ...s, dailyCreditLimit: Number(e.target.value) }))}
              />
            </div>
            <div>
              <label className="mb-1 block font-medium">Limite semanal (VCR)</label>
              <Input
                type="number"
                value={limits.weeklyCreditLimit}
                onChange={(e) => setLimits((s) => ({ ...s, weeklyCreditLimit: Number(e.target.value) }))}
              />
            </div>
            <div>
              <label className="mb-1 block font-medium">Limite mensal (VCR)</label>
              <Input
                type="number"
                value={limits.monthlyCreditLimit}
                onChange={(e) => setLimits((s) => ({ ...s, monthlyCreditLimit: Number(e.target.value) }))}
              />
            </div>
            <div>
              <label className="mb-1 block font-medium">Sessão máx. (min)</label>
              <Input
                type="number"
                value={limits.sessionMinutesLimit}
                onChange={(e) => setLimits((s) => ({ ...s, sessionMinutesLimit: Number(e.target.value) }))}
              />
            </div>
            <div className="col-span-2">
              <Button type="submit">Aplicar Limites</Button>
            </div>
          </form>
        </SectionPanel>
      </div>

      <SectionPanel
        title="Proteção ao Jogador: Suspensão Voluntária, Autoexclusão & Encerramento"
        subtitle="Todas as ações abaixo revogam imediatamente as sessões ativas."
      >
        <div className="grid gap-4 md:grid-cols-3">
          <div className="space-y-2 rounded-lg border p-4">
            <h3 className="font-semibold">Suspensão Voluntária (7 dias)</h3>
            <p className="text-xs text-[var(--muted-foreground)]">Pausa temporária voluntária com bloqueio de login.</p>
            <Button variant="secondary" onClick={() => setModalMode("suspend")}>Solicitar Pausa</Button>
          </div>
          <div className="space-y-2 rounded-lg border p-4">
            <h3 className="font-semibold">Autoexclusão (90 dias)</h3>
            <p className="text-xs text-[var(--muted-foreground)]">Bloqueia acesso e remove elegibilidade promocional.</p>
            <Button variant="danger" onClick={() => setModalMode("exclude")}>Ativar Autoexclusão</Button>
          </div>
          <div className="space-y-2 rounded-lg border p-4">
            <h3 className="font-semibold">Encerrar Conta</h3>
            <p className="text-xs text-[var(--muted-foreground)]">Pseudonimiza perfil e preserva trilha regulatória.</p>
            <Input
              type="password"
              placeholder="Confirme sua senha atual"
              value={closePassword}
              onChange={(e) => setClosePassword(e.target.value)}
            />
            <Button variant="danger" disabled={!closePassword} onClick={() => setModalMode("close")}>
              Encerrar Definitivamente
            </Button>
          </div>
        </div>
      </SectionPanel>

      <ConfirmActionModal
        open={modalMode !== null}
        danger={modalMode !== "suspend"}
        title={
          modalMode === "suspend"
            ? "Confirmar Suspensão Voluntária"
            : modalMode === "exclude"
              ? "Confirmar Autoexclusão"
              : "Confirmar Encerramento de Conta"
        }
        description="Esta ação encerrará sua sessão imediatamente e bloqueará o acesso conforme a política selecionada."
        requireConfirmWord={modalMode === "close" ? "ENCERRAR" : undefined}
        onCancel={() => setModalMode(null)}
        onConfirm={confirmControlAction}
      />
    </div>
  );
}

export default function PlayerControlsPage() {
  return <AppShell mode="player" title="Privacidade, Limites & Proteção">{() => <ControlsContent />}</AppShell>;
}
