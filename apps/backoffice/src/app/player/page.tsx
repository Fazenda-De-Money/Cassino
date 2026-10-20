"use client";

import { useCallback, useEffect, useState } from "react";
import { AppShell } from "@/components/layout/AppShell";
import { useToast } from "@/components/providers/ToastProvider";
import { DataTable } from "@/components/ui/DataTable";
import { Badge, Button, Input, SectionPanel } from "@/components/ui/primitives";
import { ApiClientError, apiFetch } from "@/lib/client/api";

interface ProfileData {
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
}

interface VerificationData {
  kyc_status: string;
  kyc_synthetic_ref: string;
  age_status: string;
  eligibility_status: string;
  risk_score: number;
  risk_tier: string;
}

interface ActivityRow {
  id: string;
  created_at: string;
  action: string;
  resource_type: string;
  outcome: string;
}

function PlayerPortalContent() {
  const { pushToast } = useToast();
  const [profile, setProfile] = useState<ProfileData | null>(null);
  const [verif, setVerif] = useState<VerificationData | null>(null);
  const [activity, setActivity] = useState<ActivityRow[]>([]);
  const [displayName, setDisplayName] = useState("");
  const [regionCode, setRegionCode] = useState("");
  const [kycRef, setKycRef] = useState("SYN-ID-2026LAB");
  const [birthYear, setBirthYear] = useState("1994");
  const [loading, setLoading] = useState(true);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [p, v, a] = await Promise.all([
        apiFetch<{ profile: ProfileData }>("/api/v1/pam/profile"),
        apiFetch<{ verifications: VerificationData }>("/api/v1/pam/verifications"),
        apiFetch<{ activity: ActivityRow[] }>("/api/v1/pam/activity"),
      ]);
      setProfile(p.profile);
      setDisplayName(p.profile.display_name);
      setRegionCode(p.profile.region_code);
      setBirthYear(String(p.profile.declared_birth_year));
      setVerif(v.verifications);
      setKycRef(v.verifications.kyc_synthetic_ref);
      setActivity(a.activity);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void loadData(), 0);
    return () => clearTimeout(t);
  }, [loadData]);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch("/api/v1/pam/profile", {
        method: "PATCH",
        body: JSON.stringify({ displayName, regionCode }),
      });
      pushToast({ kind: "success", title: "Perfil atualizado" });
      loadData();
    } catch (err) {
      pushToast({ kind: "error", title: err instanceof ApiClientError ? err.message : "Erro ao salvar" });
    }
  }

  async function runSimulatedVerifications(e: React.FormEvent) {
    e.preventDefault();
    try {
      await apiFetch("/api/v1/pam/verifications", {
        method: "POST",
        body: JSON.stringify({
          kycSyntheticRef: kycRef,
          declaredBirthYear: Number(birthYear),
          regionCode,
        }),
      });
      pushToast({ kind: "success", title: "Verificações simuladas recalculadas" });
      loadData();
    } catch (err) {
      pushToast({ kind: "error", title: err instanceof ApiClientError ? err.message : "Referência rejeitada" });
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-2">
        <SectionPanel title="Perfil do Usuário" subtitle={profile ? `${profile.email} · ${profile.synthetic_handle}` : ""}>
          <form onSubmit={saveProfile} className="space-y-4">
            <div>
              <label htmlFor="pam-name" className="mb-1 block text-xs font-medium">Nome de exibição</label>
              <Input id="pam-name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} />
            </div>
            <div>
              <label htmlFor="pam-region" className="mb-1 block text-xs font-medium">Região simulada</label>
              <Input id="pam-region" value={regionCode} onChange={(e) => setRegionCode(e.target.value)} />
            </div>
            <Button type="submit">Salvar Perfil</Button>
          </form>
        </SectionPanel>

        <SectionPanel
          title="Verificações Simuladas (KYC, Idade, Elegibilidade & Risco)"
          subtitle="Somente referências sintéticas SYN-ID-XXXX. Documentos reais são bloqueados."
        >
          {verif ? (
            <div className="mb-4 flex flex-wrap gap-2">
              <Badge tone={verif.kyc_status === "VERIFIED_SIMULATED" ? "success" : "warning"}>KYC: {verif.kyc_status}</Badge>
              <Badge tone={verif.age_status === "VERIFIED_18_PLUS" ? "success" : "danger"}>Idade: {verif.age_status}</Badge>
              <Badge tone={verif.eligibility_status === "ELIGIBLE" ? "success" : "danger"}>
                Elegibilidade: {verif.eligibility_status}
              </Badge>
              <Badge tone={verif.risk_tier === "LOW" ? "info" : "warning"}>
                Risco: {verif.risk_tier} ({verif.risk_score}/100)
              </Badge>
            </div>
          ) : null}

          <form onSubmit={runSimulatedVerifications} className="space-y-3">
            <div>
              <label htmlFor="pam-kyc-ref" className="mb-1 block text-xs font-medium">Referência sintética (SYN-ID-XXXX)</label>
              <Input id="pam-kyc-ref" value={kycRef} onChange={(e) => setKycRef(e.target.value)} />
            </div>
            <div>
              <label htmlFor="pam-birth-year" className="mb-1 block text-xs font-medium">Ano de nascimento declarado</label>
              <Input id="pam-birth-year" type="number" value={birthYear} onChange={(e) => setBirthYear(e.target.value)} />
            </div>
            <Button type="submit" variant="secondary">Executar Verificação Simulada</Button>
          </form>
        </SectionPanel>
      </div>

      <SectionPanel title="Histórico Recente de Atividade" subtitle="Eventos auditados da própria conta">
        <DataTable
          loading={loading}
          rows={activity}
          rowKey={(r) => r.id}
          columns={[
            { key: "ts", header: "Data (UTC)", render: (r) => <span className="font-mono text-xs">{r.created_at}</span> },
            { key: "act", header: "Ação", render: (r) => <span className="font-mono text-xs">{r.action}</span> },
            { key: "res", header: "Recurso", render: (r) => r.resource_type },
            {
              key: "out",
              header: "Resultado",
              render: (r) => <Badge tone={r.outcome === "SUCCESS" ? "success" : "danger"}>{r.outcome}</Badge>,
            },
          ]}
        />
      </SectionPanel>
    </div>
  );
}

export default function PlayerPage() {
  return <AppShell mode="player" title="Meu Perfil & Verificações">{() => <PlayerPortalContent />}</AppShell>;
}
