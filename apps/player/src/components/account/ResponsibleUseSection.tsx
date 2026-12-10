"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input, PasswordInput } from "@/components/ui/FormFields";
import { Modal } from "@/components/ui/Modal";
import { Skeleton } from "@/components/ui/Skeleton";
import { AUTH_QUERY_KEYS, invalidateAuthSession } from "@/lib/auth/session-query";
import { ApiClientError, playerFetch } from "@/lib/client/api";
import { useUiStore } from "@/stores/ui-store";

interface LimitsData {
  daily_credit_limit: number;
  weekly_credit_limit: number;
  monthly_credit_limit: number;
  session_minutes_limit: number;
  reality_check_minutes: number;
}

export function ResponsibleUseSection({ nextPath = "/account/responsible-use" }: { nextPath?: string }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const pushToast = useUiStore((s) => s.pushToast);

  const limitsQuery = useQuery({
    queryKey: ["pam", "limits"],
    queryFn: () => playerFetch<{ limits: LimitsData }>("/api/pam/limits"),
    retry: false,
  });

  const [limitsDraft, setLimitsDraft] = useState<Partial<Record<keyof LimitsData, string>>>({});
  const [modalKind, setModalKind] = useState<"suspend" | "exclude" | "close" | null>(null);
  const [actionDays, setActionDays] = useState("7");
  const [actionReason, setActionReason] = useState("Pausa voluntária solicitada pelo usuário.");
  const [currentPassword, setCurrentPassword] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const limits = limitsQuery.data?.limits;
  const isAuthError =
    limitsQuery.error instanceof ApiClientError &&
    (limitsQuery.error.status === 401 || limitsQuery.error.status === 403);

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
      pushToast({ kind: "success", title: "Limites de uso salvos" });
    } catch (err) {
      pushToast({
        kind: "error",
        title: "Não foi possível salvar os limites",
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
      await invalidateAuthSession(queryClient);
      pushToast({ kind: "warning", title: "Solicitação aplicada e sessão encerrada" });
      router.push("/login");
    } catch (err) {
      setActionError(err instanceof ApiClientError ? err.message : "Falha ao concluir operação.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <AlertBanner
        kind="info"
        title="Controle transparente de tempo e créditos FCRED"
        detail="Todas as opções de pausa, limitação de tempo e encerramento ficam acessíveis sem barreiras nem mensagens coercitivas."
      />

      {limitsQuery.isLoading ? (
        <Skeleton className="h-56 rounded-xl" />
      ) : isAuthError || !limits ? (
        <EmptyState
          title="Entre na conta para ajustar limites e pausas"
          description="Você precisa estar autenticado para configurar limites de tempo ou pausas voluntárias."
          action={
            <Link
              href={`/login?next=${encodeURIComponent(nextPath)}`}
              className="inline-flex min-h-11 items-center rounded-full bg-[var(--primary)] px-5 text-sm font-bold text-[var(--primary-foreground)]"
            >
              Entrar na conta
            </Link>
          }
        />
      ) : (
        <>
          <Card>
            <CardHeader
              title="Limitação de tempo de utilização e créditos FCRED"
              subtitle="Defina alertas de tempo e tetos demonstrativos em FCRED (sem dinheiro real)."
            />
            <form onSubmit={saveLimits} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Input
                label="Teto diário demonstrativo (FCRED)"
                type="number"
                min={10}
                max={100000}
                value={limitsDraft.daily_credit_limit ?? String(limits.daily_credit_limit)}
                onChange={(e) => setLimitsDraft((d) => ({ ...d, daily_credit_limit: e.target.value }))}
              />
              <Input
                label="Teto semanal demonstrativo (FCRED)"
                type="number"
                min={10}
                max={500000}
                value={limitsDraft.weekly_credit_limit ?? String(limits.weekly_credit_limit)}
                onChange={(e) => setLimitsDraft((d) => ({ ...d, weekly_credit_limit: e.target.value }))}
              />
              <Input
                label="Teto mensal demonstrativo (FCRED)"
                type="number"
                min={10}
                max={2000000}
                value={limitsDraft.monthly_credit_limit ?? String(limits.monthly_credit_limit)}
                onChange={(e) => setLimitsDraft((d) => ({ ...d, monthly_credit_limit: e.target.value }))}
              />
              <Input
                label="Tempo máximo por sessão (min)"
                type="number"
                min={15}
                max={480}
                value={limitsDraft.session_minutes_limit ?? String(limits.session_minutes_limit)}
                onChange={(e) => setLimitsDraft((d) => ({ ...d, session_minutes_limit: e.target.value }))}
              />
              <Input
                label="Aviso de tempo de uso (min)"
                type="number"
                min={5}
                max={120}
                value={limitsDraft.reality_check_minutes ?? String(limits.reality_check_minutes)}
                onChange={(e) => setLimitsDraft((d) => ({ ...d, reality_check_minutes: e.target.value }))}
              />
              <div className="flex items-end">
                <Button type="submit" loading={busy} className="w-full">
                  Salvar limites
                </Button>
              </div>
            </form>
          </Card>

          <Card>
            <CardHeader
              title="Pausas voluntárias e encerramento da conta"
              subtitle="Ao confirmar qualquer opção abaixo, o acesso é bloqueado imediatamente pelo período escolhido."
            />
            <div className="flex flex-wrap gap-3">
              <Button
                variant="secondary"
                onClick={() => {
                  setActionDays("7");
                  setActionError(null);
                  setModalKind("suspend");
                }}
              >
                Solicitar pausa voluntária
              </Button>
              <Button
                variant="destructive"
                onClick={() => {
                  setActionDays("30");
                  setActionError(null);
                  setModalKind("exclude");
                }}
              >
                Autoexclusão prolongada
              </Button>
              <Button
                variant="destructive"
                onClick={() => {
                  setActionError(null);
                  setModalKind("close");
                }}
              >
                Encerrar conta
              </Button>
              <Link
                href="/account/support"
                className="inline-flex min-h-11 items-center rounded-full border border-[var(--border)] px-4 text-sm font-semibold text-[var(--foreground)] hover:border-[var(--primary)]"
              >
                Acessar suporte
              </Link>
            </div>
          </Card>
        </>
      )}

      <Modal
        open={modalKind !== null}
        title={
          modalKind === "suspend"
            ? "Confirmar pausa voluntária"
            : modalKind === "exclude"
              ? "Confirmar autoexclusão"
              : "Confirmar encerramento da conta"
        }
        description="Sua sessão atual será encerrada assim que a solicitação for confirmada."
        onClose={() => setModalKind(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setModalKind(null)}>
              Cancelar
            </Button>
            <Button variant="destructive" loading={busy} onClick={() => void executeAccountControl()}>
              Confirmar solicitação
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          {actionError ? <AlertBanner kind="error" title="Não foi possível concluir" detail={actionError} /> : null}
          {modalKind === "close" ? (
            <PasswordInput
              label="Confirme sua senha atual"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              required
            />
          ) : (
            <Input
              label={modalKind === "suspend" ? "Duração da pausa em dias (1 a 90)" : "Duração em dias (30 a 1825)"}
              type="number"
              value={actionDays}
              onChange={(e) => setActionDays(e.target.value)}
              required
            />
          )}
          <Input
            label="Motivo (opcional ou informativo)"
            value={actionReason}
            onChange={(e) => setActionReason(e.target.value)}
            required
          />
        </div>
      </Modal>
    </div>
  );
}
