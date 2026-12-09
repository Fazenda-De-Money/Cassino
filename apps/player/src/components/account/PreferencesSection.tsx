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
import { AUTH_QUERY_KEYS } from "@/lib/auth/session-query";
import { ApiClientError, playerFetch } from "@/lib/client/api";
import { type GraphicsQuality, type PreferredLocale, useUiStore } from "@/stores/ui-store";

interface PrivacyData {
  marketing_opt_in: number;
  analytics_opt_in: number;
  personalized_offers_opt_in: number;
  session_anomaly_alerts: number;
}

interface PamLocaleProfile {
  locale?: string;
}

type SyncState = "idle" | "saving" | "saved" | "error";

export function PreferencesSection() {
  const queryClient = useQueryClient();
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

  const [localeSync, setLocaleSync] = useState<SyncState>("idle");
  const [localeError, setLocaleError] = useState<string | null>(null);
  const [privacySync, setPrivacySync] = useState<SyncState>("idle");

  const profileQuery = useQuery({
    queryKey: AUTH_QUERY_KEYS.pamProfile,
    queryFn: () => playerFetch<{ profile: PamLocaleProfile }>("/api/pam/profile"),
    retry: false,
  });

  const privacyQuery = useQuery({
    queryKey: ["pam", "privacy"],
    queryFn: () => playerFetch<{ privacy: PrivacyData }>("/api/pam/privacy"),
    retry: false,
  });

  const privacy = privacyQuery.data?.privacy;
  const activeLocale =
    profileQuery.data?.profile?.locale === "en-US" || profileQuery.data?.profile?.locale === "pt-BR"
      ? profileQuery.data.profile.locale
      : preferredLocale;
  const isUnauth =
    privacyQuery.error instanceof ApiClientError &&
    (privacyQuery.error.status === 401 || privacyQuery.error.status === 403);

  async function handleLocaleChange(nextLocale: PreferredLocale) {
    setPreferredLocale(nextLocale);
    setLocaleError(null);
    if (isUnauth) {
      setLocaleSync("saved");
      return;
    }
    setLocaleSync("saving");
    try {
      await playerFetch("/api/pam/profile", {
        method: "PATCH",
        body: JSON.stringify({ locale: nextLocale }),
      });
      await queryClient.invalidateQueries({ queryKey: AUTH_QUERY_KEYS.pamProfile });
      setLocaleSync("saved");
      pushToast({ kind: "success", title: "Idioma sincronizado com a conta" });
    } catch (err) {
      setLocaleSync("error");
      const msg = err instanceof ApiClientError ? err.message : "Não foi possível salvar o idioma na conta.";
      setLocaleError(msg);
      pushToast({ kind: "error", title: "Falha ao sincronizar idioma", detail: msg });
    }
  }

  async function togglePrivacy(
    field: "marketingOptIn" | "analyticsOptIn" | "personalizedOffersOptIn" | "sessionAnomalyAlerts",
    nextValue: boolean,
  ) {
    setPrivacySync("saving");
    try {
      await playerFetch("/api/pam/privacy", {
        method: "PATCH",
        body: JSON.stringify({ [field]: nextValue }),
      });
      await queryClient.invalidateQueries({ queryKey: ["pam", "privacy"] });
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

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader
          title="Idioma, Aparência e Conforto Visual"
          subtitle="O idioma é sincronizado com sua conta quando conectada; tema, movimento e gráficos ficam salvos neste navegador."
          action={<Badge tone={isUnauth ? "neutral" : "primary"}>{isUnauth ? "Local" : "Idioma PAM + Local"}</Badge>}
        />
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <p className="text-sm font-semibold text-[var(--foreground)]">Tema visual</p>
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

          <div>
            <Select
              label="Idioma da interface"
              value={activeLocale}
              disabled={localeSync === "saving"}
              onChange={(e) => void handleLocaleChange(e.target.value as PreferredLocale)}
            >
              <option value="pt-BR">Português (Brasil)</option>
              <option value="en-US">English (US)</option>
            </Select>
            {localeSync === "saving" ? (
              <p className="mt-1 text-xs text-[var(--muted-foreground)]">Salvando idioma na conta…</p>
            ) : localeSync === "saved" ? (
              <p className="mt-1 text-xs text-[var(--primary)]">
                {isUnauth ? "Idioma aplicado neste navegador." : "Idioma sincronizado com a conta."}
              </p>
            ) : localeSync === "error" && localeError ? (
              <div className="mt-1 flex items-center gap-2 text-xs text-red-400">
                <span>{localeError}</span>
                <button
                  type="button"
                  onClick={() => void handleLocaleChange(preferredLocale)}
                  className="underline hover:text-red-300"
                >
                  Tentar novamente
                </button>
              </div>
            ) : null}
          </div>

          <Select
            label="Qualidade gráfica dos jogos"
            value={graphicsQuality}
            onChange={(e) => setGraphicsQuality(e.target.value as GraphicsQuality)}
          >
            <option value="high">Alta definição</option>
            <option value="eco">Econômica (menor consumo de GPU)</option>
          </Select>

          <div className="flex items-end">
            <Switch
              label="Reduzir movimento e animações"
              description="Minimiza transições e efeitos de câmera na plataforma."
              checked={reducedMotion}
              onChange={setReducedMotion}
              className="w-full"
            />
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Áudio dos Jogos"
          subtitle="Volume mestre, música ambiente e efeitos sonoros aplicados neste navegador."
          action={<Badge tone="neutral">Local (navegador)</Badge>}
        />
        <div className="space-y-4">
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] px-4 py-3">
            <div className="mb-2 flex items-center justify-between text-sm font-semibold">
              <label htmlFor="pref-master-volume" className="text-[var(--foreground)]">
                Volume geral
              </label>
              <span className="font-mono text-xs text-[var(--primary)]">
                {Math.round(masterVolume * 100)}%
              </span>
            </div>
            <input
              id="pref-master-volume"
              type="range"
              min={0}
              max={100}
              value={Math.round(masterVolume * 100)}
              onChange={(e) => setMasterVolume(Number(e.target.value) / 100)}
              className="h-2 w-full cursor-pointer accent-[var(--primary)]"
            />
          </div>

          <div className="grid gap-3 md:grid-cols-3">
            <Switch
              label="Áudio habilitado"
              checked={soundEnabled}
              onChange={setSoundEnabled}
            />
            <Switch
              label="Música ambiente"
              checked={musicEnabled}
              onChange={setMusicEnabled}
            />
            <Switch
              label="Efeitos sonoros (SFX)"
              checked={sfxEnabled}
              onChange={setSfxEnabled}
            />
          </div>
        </div>
      </Card>

      <Card>
        <CardHeader
          title="Notificações de Segurança e Privacidade"
          subtitle="Preferências persistidas na sua conta PAM quando conectada."
          action={
            <Badge tone={privacySync === "error" ? "danger" : privacySync === "saved" ? "success" : "primary"}>
              {privacySync === "saving" ? "Salvando…" : privacySync === "saved" ? "Sincronizado" : "Conta PAM"}
            </Badge>
          }
        />
        {privacy ? (
          <div className="grid gap-3 md:grid-cols-2">
            <Switch
              label="Notificações de segurança de sessão"
              description="Alertas sobre novos acessos ou alteração de credenciais."
              checked={Boolean(privacy.session_anomaly_alerts)}
              onChange={(next) => void togglePrivacy("sessionAnomalyAlerts", next)}
            />
            <Switch
              label="Métricas anônimas de uso"
              description="Ajuda a melhorar desempenho e estabilidade."
              checked={Boolean(privacy.analytics_opt_in)}
              onChange={(next) => void togglePrivacy("analyticsOptIn", next)}
            />
          </div>
        ) : (
          <AlertBanner
            kind="info"
            title={isUnauth ? "Entre para sincronizar alertas da conta" : "Carregando preferências da conta"}
            detail={
              isUnauth
                ? "Suas preferências locais de áudio, idioma, movimento e qualidade gráfica já estão ativas neste navegador."
                : "Consultando configurações vinculadas ao cadastro..."
            }
          />
        )}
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
