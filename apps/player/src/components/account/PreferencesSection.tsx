"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState } from "react";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { Select } from "@/components/ui/FormFields";
import { Switch } from "@/components/ui/Switch";
import {
  fetchPreferences,
  patchPreferences,
  PLAYER_SERVICES_KEYS,
  type ServerPreferences,
} from "@/lib/account/player-services-client";
import { AUTH_QUERY_KEYS, useAuthSession } from "@/lib/auth/session-query";
import { ApiClientError, playerFetch } from "@/lib/client/api";
import { type GraphicsQuality, type PreferredLocale, useUiStore } from "@/stores/ui-store";

interface PrivacyData {
  marketing_opt_in: number;
  analytics_opt_in: number;
  personalized_offers_opt_in: number;
  session_anomaly_alerts: number;
}

type SyncState = "idle" | "saving" | "saved" | "error";

export function PreferencesSection() {
  const queryClient = useQueryClient();
  const meQuery = useAuthSession();
  const actor = meQuery.data?.authenticated ? meQuery.data.actor : null;
  const isUnauth = !actor;

  const theme = useUiStore((s) => s.theme);
  const setTheme = useUiStore((s) => s.setTheme);
  const preferredLocale = useUiStore((s) => s.preferredLocale);
  const setPreferredLocale = useUiStore((s) => s.setPreferredLocale);
  const masterVolume = useUiStore((s) => s.masterVolume);
  const setMasterVolume = useUiStore((s) => s.setMasterVolume);
  const soundEnabled = useUiStore((s) => s.soundEnabled);
  const setSoundEnabled = useUiStore((s) => s.setSoundEnabled);
  const musicEnabled = useUiStore((s) => s.musicEnabled);
  const setMusicEnabled = useUiStore((s) => s.setMusicEnabled);
  const sfxEnabled = useUiStore((s) => s.sfxEnabled);
  const setSfxEnabled = useUiStore((s) => s.setSfxEnabled);
  const graphicsQuality = useUiStore((s) => s.graphicsQuality);
  const setGraphicsQuality = useUiStore((s) => s.setGraphicsQuality);
  const reducedMotion = useUiStore((s) => s.prefersReducedMotionOverride);
  const setReducedMotion = useUiStore((s) => s.setReducedMotionOverride);
  const pushToast = useUiStore((s) => s.pushToast);

  const [prefSync, setPrefSync] = useState<SyncState>("idle");
  const [localeError, setLocaleError] = useState<string | null>(null);
  const [privacySync, setPrivacySync] = useState<SyncState>("idle");

  const prefsQuery = useQuery({
    queryKey: PLAYER_SERVICES_KEYS.preferences(actor?.id),
    queryFn: fetchPreferences,
    enabled: Boolean(actor?.id),
    retry: false,
  });

  const privacyQuery = useQuery({
    queryKey: ["pam", "privacy"],
    queryFn: () => playerFetch<{ privacy: PrivacyData }>("/api/pam/privacy"),
    enabled: Boolean(actor?.id),
    retry: false,
  });

  const serverPrefs = prefsQuery.data?.preferences;
  const privacy = privacyQuery.data?.privacy;

  async function syncAccountPrefs(patch: Partial<Omit<ServerPreferences, "updatedAt">>) {
    if (isUnauth) {
      setPrefSync("saved");
      return;
    }
    setPrefSync("saving");
    try {
      await patchPreferences(patch);
      await queryClient.invalidateQueries({ queryKey: PLAYER_SERVICES_KEYS.preferences(actor?.id) });
      setPrefSync("saved");
    } catch (err) {
      setPrefSync("error");
      pushToast({
        kind: "error",
        title: "Falha ao salvar preferência na conta",
        detail: err instanceof ApiClientError ? err.message : undefined,
      });
    }
  }

  async function handleLocaleChange(nextLocale: PreferredLocale) {
    setPreferredLocale(nextLocale);
    setLocaleError(null);
    if (isUnauth) {
      setPrefSync("saved");
      return;
    }
    setPrefSync("saving");
    try {
      await Promise.all([
        patchPreferences({ locale: nextLocale }),
        playerFetch("/api/pam/profile", { method: "PATCH", body: JSON.stringify({ locale: nextLocale }) }),
      ]);
      await queryClient.invalidateQueries({ queryKey: AUTH_QUERY_KEYS.pamProfile });
      await queryClient.invalidateQueries({ queryKey: PLAYER_SERVICES_KEYS.preferences(actor?.id) });
      setPrefSync("saved");
      pushToast({ kind: "success", title: "Idioma sincronizado com a conta" });
    } catch (err) {
      setPrefSync("error");
      const msg = err instanceof ApiClientError ? err.message : "Não foi possível salvar o idioma na conta.";
      setLocaleError(msg);
      pushToast({ kind: "error", title: "Falha ao sincronizar idioma", detail: msg });
    }
  }

  async function togglePrivacy(field: "analyticsOptIn" | "sessionAnomalyAlerts", nextValue: boolean) {
    setPrivacySync("saving");
    try {
      await playerFetch("/api/pam/privacy", { method: "PATCH", body: JSON.stringify({ [field]: nextValue }) });
      await queryClient.invalidateQueries({ queryKey: ["pam", "privacy"] });
      window.dispatchEvent(new Event("cz:analytics-consent")); // beacon reavalia no servidor e descarta fila antiga
      setPrivacySync("saved");
      pushToast({ kind: "success", title: "Preferência atualizada" });
    } catch (err) {
      setPrivacySync("error");
      pushToast({
        kind: "error",
        title: "Falha ao salvar preferência",
        detail: err instanceof Error ? err.message : undefined,
      });
    }
  }

  const badgeTone = prefSync === "error" ? "danger" : prefSync === "saved" ? "success" : isUnauth ? "neutral" : "primary";
  const badgeText = isUnauth
    ? "Local (navegador)"
    : prefSync === "saving"
      ? "Salvando…"
      : prefSync === "saved"
        ? "Sincronizado na conta"
        : "Conta conectada";

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          title="Idioma, Aparência e Conforto Visual"
          subtitle="Com sessão conectada, suas preferências são persistidas no servidor por conta e mantidas neste dispositivo."
          action={<Badge tone={badgeTone}>{badgeText}</Badge>}
        />
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <p className="text-sm font-semibold text-[var(--foreground)]">Tema visual</p>
            <div className="flex gap-2">
              <Button
                variant={theme === "dark" ? "primary" : "secondary"}
                aria-pressed={theme === "dark"}
                onClick={() => {
                  setTheme("dark");
                  void syncAccountPrefs({ theme: "dark" });
                }}
                className="flex-1"
              >
                Escuro Esmeralda
              </Button>
              <Button
                variant={theme === "light" ? "primary" : "secondary"}
                aria-pressed={theme === "light"}
                onClick={() => {
                  setTheme("light");
                  void syncAccountPrefs({ theme: "light" });
                }}
                className="flex-1"
              >
                Claro Acessível
              </Button>
            </div>
          </div>

          <div>
            <Select
              label="Idioma da interface"
              value={serverPrefs?.locale ?? preferredLocale}
              disabled={prefSync === "saving"}
              onChange={(e) => void handleLocaleChange(e.target.value as PreferredLocale)}
            >
              <option value="pt-BR">Português (Brasil)</option>
              <option value="en-US">English (US)</option>
            </Select>
            {localeError ? (
              <div className="mt-1 flex items-center gap-2 text-xs text-red-400">
                <span>{localeError}</span>
                <button type="button" onClick={() => void handleLocaleChange(preferredLocale)} className="underline">
                  Tentar novamente
                </button>
              </div>
            ) : null}
          </div>

          <Select
            label="Qualidade gráfica dos jogos"
            value={graphicsQuality}
            onChange={(e) => {
              const q = e.target.value as GraphicsQuality;
              setGraphicsQuality(q);
              void syncAccountPrefs({ graphicsQuality: q });
            }}
          >
            <option value="high">Alta definição</option>
            <option value="eco">Econômica (menor consumo de GPU)</option>
          </Select>

          <div className="flex items-end">
            <Switch
              label="Reduzir movimento e animações"
              description="Minimiza transições e efeitos de câmera na plataforma."
              checked={reducedMotion}
              onChange={(next) => {
                setReducedMotion(next);
                void syncAccountPrefs({ reducedMotion: next });
              }}
              className="w-full"
            />
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Áudio dos Jogos"
          subtitle="Configurações sonoras aplicadas ao dispositivo e salvas na sua conta quando conectada."
          action={<Badge tone={badgeTone}>{badgeText}</Badge>}
        />
        <div className="space-y-4">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
            <div className="mb-2 flex items-center justify-between text-sm font-semibold">
              <label htmlFor="pref-master-volume" className="text-[var(--foreground)]">
                Volume geral
              </label>
              <span className="font-mono text-xs text-[var(--primary)]">{Math.round(masterVolume * 100)}%</span>
            </div>
            <input
              id="pref-master-volume"
              type="range"
              min={0}
              max={100}
              value={Math.round(masterVolume * 100)}
              onChange={(e) => {
                const vol = Number(e.target.value) / 100;
                setMasterVolume(vol);
                void syncAccountPrefs({ masterVolume: vol });
              }}
              className="h-2 w-full cursor-pointer accent-[var(--primary)]"
            />
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            <Switch
              label="Áudio habilitado"
              checked={soundEnabled}
              onChange={(next) => {
                setSoundEnabled(next);
                void syncAccountPrefs({ soundEnabled: next });
              }}
            />
            <Switch
              label="Música ambiente"
              checked={musicEnabled}
              onChange={(next) => {
                setMusicEnabled(next);
                void syncAccountPrefs({ musicEnabled: next, soundEnabled: next || sfxEnabled });
              }}
            />
            <Switch
              label="Efeitos sonoros (SFX)"
              checked={sfxEnabled}
              onChange={(next) => {
                setSfxEnabled(next);
                void syncAccountPrefs({ sfxEnabled: next, soundEnabled: next || musicEnabled });
              }}
            />
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Notificações Operacionais e Privacidade"
          subtitle="Escolha quais avisos reais deseja receber em /account/notifications (sem alertas promocionais)."
          action={
            <Badge tone={privacySync === "error" ? "danger" : privacySync === "saved" ? "success" : "primary"}>
              {isUnauth ? "Requer login" : privacySync === "saving" ? "Salvando…" : "Conta PAM"}
            </Badge>
          }
        />
        {!isUnauth && serverPrefs ? (
          <div className="mb-4 grid gap-3 md:grid-cols-2">
            <Switch
              label="Respostas da central de suporte"
              checked={serverPrefs.notifySupportReply}
              onChange={(next) => void syncAccountPrefs({ notifySupportReply: next })}
            />
            <Switch
              label="Mudanças de status em chamados"
              checked={serverPrefs.notifyTicketStatus}
              onChange={(next) => void syncAccountPrefs({ notifyTicketStatus: next })}
            />
            <Switch
              label="Alertas de segurança e conta"
              checked={serverPrefs.notifySecurity && serverPrefs.notifyAccount}
              onChange={(next) => void syncAccountPrefs({ notifySecurity: next, notifyAccount: next })}
            />
            <Switch
              label="Avisos institucionais autorizados"
              checked={serverPrefs.notifyInstitutional}
              onChange={(next) => void syncAccountPrefs({ notifyInstitutional: next })}
            />
          </div>
        ) : null}

        {privacy ? (
          <div className="grid gap-3 md:grid-cols-2">
            <Switch
              label="Notificações de segurança de sessão"
              description="Alertas sobre novos acessos ou alteração de credenciais."
              checked={Boolean(privacy.session_anomaly_alerts)}
              onChange={(next) => void togglePrivacy("sessionAnomalyAlerts", next)}
            />
            <Switch
              label="Telemetria opcional de uso e desempenho"
              description="Agregados sem dados pessoais. Desligada por padrão; GPC/Do Not Track também desligam."
              checked={Boolean(privacy.analytics_opt_in)}
              onChange={(next) => void togglePrivacy("analyticsOptIn", next)}
            />
          </div>
        ) : isUnauth ? (
          <AlertBanner
            kind="info"
            title="Entre para sincronizar alertas da conta"
            detail="Suas preferências de áudio, idioma, tema e movimento já funcionam localmente e serão vinculadas ao entrar."
          />
        ) : null}
        <div className="mt-4 flex flex-wrap gap-3">
          <Link
            href="/account/privacy"
            className="inline-flex min-h-11 items-center rounded-full border border-[var(--border)] px-4 text-sm font-semibold text-[var(--foreground)] hover:border-[var(--primary)]"
          >
            Gerenciar privacidade completa
          </Link>
        </div>
      </Card>
    </div>
  );
}
