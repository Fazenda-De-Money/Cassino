"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { PlayerShell } from "@/components/layout/PlayerShell";
import { MathVerificationPanel } from "@/components/verification/MathVerificationPanel";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { Card, CardHeader } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input, Select } from "@/components/ui/FormFields";
import { Skeleton } from "@/components/ui/Skeleton";
import { ApiClientError, playerFetch } from "@/lib/client/api";
import { useUiStore } from "@/stores/ui-store";

interface VerificationRecord {
  kyc_status: string;
  kyc_synthetic_ref: string | null;
  age_status: string;
  eligibility_status: string;
  risk_score: number;
  risk_tier: string;
}

export default function VerificationPage() {
  const queryClient = useQueryClient();
  const pushToast = useUiStore((s) => s.pushToast);

  const { data, isLoading, error } = useQuery({
    queryKey: ["pam", "verifications"],
    queryFn: () => playerFetch<{ verifications: VerificationRecord }>("/api/pam/verifications"),
    retry: false,
  });

  const [tab, setTab] = useState<"math" | "pam">("math");
  const [kycSyntheticRef, setKycSyntheticRef] = useState("SYN-KYC-2026-001");
  const [declaredBirthYear, setDeclaredBirthYear] = useState("1995");
  const [regionCode, setRegionCode] = useState("BR-LAB");
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const ver = data?.verifications;
  const isAuthError = error instanceof ApiClientError && (error.status === 401 || error.status === 403);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setSubmitting(true);
    setFormError(null);
    try {
      await playerFetch("/api/pam/verifications", {
        method: "POST",
        body: JSON.stringify({
          kycSyntheticRef: kycSyntheticRef.trim(),
          declaredBirthYear: Number.parseInt(declaredBirthYear, 10),
          regionCode,
        }),
      });
      await queryClient.invalidateQueries({ queryKey: ["pam", "verifications"] });
      pushToast({ kind: "success", title: "Verificação sintética reavaliada no PAM" });
    } catch (err) {
      setFormError(err instanceof ApiClientError ? err.message : "Erro ao enviar verificação sintética.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <PlayerShell
      title="Verificações & Prova Matemática"
      subtitle="Auditoria independente pós-rotação (Commit-Reveal T2 09B) e avaliações simuladas de elegibilidade PAM sem documentos reais."
    >
      <div className="space-y-6">
        <div role="tablist" aria-label="Modos de verificação" className="flex flex-wrap gap-2 border-b border-[var(--border)] pb-3">
          <button
            type="button"
            role="tab"
            aria-selected={tab === "math"}
            onClick={() => setTab("math")}
            className={`min-h-11 rounded-md px-4 py-2 text-sm font-semibold transition-colors ${
              tab === "math"
                ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                : "border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] hover:bg-[var(--muted)]"
            }`}
          >
            Verificação Matemática (Commit-Reveal)
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === "pam"}
            onClick={() => setTab("pam")}
            className={`min-h-11 rounded-md px-4 py-2 text-sm font-semibold transition-colors ${
              tab === "pam"
                ? "bg-[var(--primary)] text-[var(--primary-foreground)]"
                : "border border-[var(--border)] bg-[var(--surface)] text-[var(--foreground)] hover:bg-[var(--muted)]"
            }`}
          >
            Elegibilidade & Risco PAM (Sintético)
          </button>
        </div>

        {tab === "math" ? (
          <MathVerificationPanel />
        ) : (
          <div className="space-y-6">
            <AlertBanner
              kind="warning"
              title="Proibido inserir CPF, RG, passaporte ou documentos reais"
              detail="Use exclusivamente referências sintéticas iniciadas por SYN- (ex.: SYN-KYC-2026-001). O motor de risco simulado avalia idade >= 18 e região."
            />

        {isLoading ? (
          <Skeleton className="h-48" />
        ) : isAuthError ? (
          <EmptyState
            title="Autenticação necessária"
            description={(error as ApiClientError).message}
            action={
              <Link
                href="/login"
                className="inline-flex min-h-11 items-center rounded-md bg-[var(--primary)] px-4 py-2 text-sm font-semibold text-[var(--primary-foreground)]"
              >
                Entrar no PAM
              </Link>
            }
          />
        ) : ver ? (
          <div className="grid gap-6 lg:grid-cols-2">
            <Card>
              <CardHeader title="Estado Simulado Atual" />
              <dl className="grid grid-cols-2 gap-4 text-sm">
                <div>
                  <dt className="text-xs text-[var(--muted-foreground)]">Identidade Simulada</dt>
                  <dd className="mt-1">
                    <Badge tone={ver.kyc_status === "VERIFIED_SIMULATED" ? "success" : "warning"}>{ver.kyc_status}</Badge>
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[var(--muted-foreground)]">Verificação Etária</dt>
                  <dd className="mt-1">
                    <Badge tone={ver.age_status === "VERIFIED_18_PLUS" ? "success" : "danger"}>{ver.age_status}</Badge>
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[var(--muted-foreground)]">Elegibilidade Regional</dt>
                  <dd className="mt-1">
                    <Badge tone={ver.eligibility_status === "ELIGIBLE" ? "success" : "danger"}>{ver.eligibility_status}</Badge>
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-[var(--muted-foreground)]">Risco Simulado</dt>
                  <dd className="mt-1 font-mono font-semibold tabular-nums">
                    {ver.risk_tier} (score {ver.risk_score})
                  </dd>
                </div>
              </dl>
            </Card>

            <Card>
              <CardHeader title="Submeter Nova Avaliação Sintética" />
              {formError ? <AlertBanner kind="error" title="Validação sintética recusada" detail={formError} className="mb-4" /> : null}
              <form onSubmit={handleSubmit} className="space-y-4">
                <Input
                  label="Referência sintética KYC"
                  value={kycSyntheticRef}
                  onChange={(e) => setKycSyntheticRef(e.target.value)}
                  required
                  hint="Formato sintético recomendado: SYN-KYC-2026-001"
                />
                <Input
                  label="Ano de nascimento sintético"
                  type="number"
                  min={1920}
                  max={2025}
                  value={declaredBirthYear}
                  onChange={(e) => setDeclaredBirthYear(e.target.value)}
                  required
                />
                <Select label="Código de região" value={regionCode} onChange={(e) => setRegionCode(e.target.value)}>
                  <option value="BR-LAB">BR-LAB (Elegível)</option>
                  <option value="EU-LAB">EU-LAB (Elegível)</option>
                  <option value="RESTRICTED-01">RESTRICTED-01 (Bloqueio simulado)</option>
                </Select>
                <Button type="submit" loading={submitting}>
                  Executar avaliação simulada
                </Button>
              </form>
            </Card>
          </div>
        ) : null}
          </div>
        )}
      </div>
    </PlayerShell>
  );
}
