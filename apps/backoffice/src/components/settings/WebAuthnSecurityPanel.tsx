"use client";

import { useCallback, useEffect, useState } from "react";
import { useToast } from "@/components/providers/ToastProvider";
import { ConfirmActionModal } from "@/components/ui/ConfirmActionModal";
import { Badge, Button, Input, SectionPanel } from "@/components/ui/primitives";
import { ApiClientError, apiFetch } from "@/lib/client/api";

interface CredentialRow {
  id: string;
  credential_id: string;
  algorithm: number;
  sign_count: number;
  label: string | null;
  created_at: string;
  last_used_at: string | null;
  revoked_at: string | null;
}

const b64uToBuf = (s: string): ArrayBuffer => {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (s.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out.buffer;
};

const bufToB64u = (buf: ArrayBuffer): string => {
  const bytes = new Uint8Array(buf);
  let bin = "";
  for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
};

export function WebAuthnSecurityPanel() {
  const { pushToast } = useToast();
  const [rows, setRows] = useState<CredentialRow[]>([]);
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [revokeId, setRevokeId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await apiFetch<{ credentials: CredentialRow[] }>("/api/v1/admin/webauthn/credentials");
      setRows(res.credentials);
    } catch {
      /* toast opcional na listagem */
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => void load(), 0);
    return () => clearTimeout(t);
  }, [load]);

  async function handleRegister() {
    if (typeof window === "undefined" || !("PublicKeyCredential" in window)) {
      pushToast({ kind: "error", title: "Navegador sem suporte a WebAuthn neste contexto." });
      return;
    }
    setBusy(true);
    try {
      const { options } = await apiFetch<{
        options: {
          challenge: string;
          rp: PublicKeyCredentialRpEntity;
          user: { id: string; name: string; displayName: string };
          pubKeyCredParams: PublicKeyCredentialParameters[];
          authenticatorSelection?: AuthenticatorSelectionCriteria;
          excludeCredentials?: Array<{ id: string; type: "public-key" }>;
          timeout: number;
          attestation?: AttestationConveyancePreference;
        };
      }>("/api/v1/admin/webauthn/register/options", { method: "POST" });

      const cred = (await navigator.credentials.create({
        publicKey: {
          ...options,
          challenge: b64uToBuf(options.challenge),
          user: { ...options.user, id: b64uToBuf(options.user.id) },
          excludeCredentials: (options.excludeCredentials ?? []).map((c) => ({ ...c, id: b64uToBuf(c.id) })),
        },
      })) as PublicKeyCredential | null;

      if (!cred) throw new Error("Cadastro cancelado.");
      const att = cred.response as AuthenticatorAttestationResponse;
      const transports = typeof att.getTransports === "function" ? att.getTransports() : undefined;

      await apiFetch("/api/v1/admin/webauthn/register/verify", {
        method: "POST",
        body: JSON.stringify({
          clientDataJSON: bufToB64u(att.clientDataJSON),
          attestationObject: bufToB64u(att.attestationObject),
          label: label.trim() || "Chave Backoffice",
          transports,
        }),
      });
      setLabel("");
      pushToast({ kind: "success", title: "Autenticador WebAuthn cadastrado (TOTP preservado)." });
      await load();
    } catch (err) {
      pushToast({ kind: "error", title: err instanceof ApiClientError ? err.message : (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function handleAuthenticate() {
    if (typeof window === "undefined" || !("PublicKeyCredential" in window)) {
      pushToast({ kind: "error", title: "Navegador sem suporte a WebAuthn." });
      return;
    }
    setBusy(true);
    try {
      const { options } = await apiFetch<{
        options: {
          challenge: string;
          rpId: string;
          allowCredentials: Array<{ id: string; type: "public-key" }>;
          userVerification: UserVerificationRequirement;
          timeout: number;
        };
      }>("/api/v1/admin/webauthn/authenticate/options", { method: "POST" });

      const assertion = (await navigator.credentials.get({
        publicKey: {
          ...options,
          challenge: b64uToBuf(options.challenge),
          allowCredentials: options.allowCredentials.map((c) => ({ ...c, id: b64uToBuf(c.id) })),
        },
      })) as PublicKeyCredential | null;

      if (!assertion) throw new Error("Autenticação cancelada.");
      const res = assertion.response as AuthenticatorAssertionResponse;
      const verified = await apiFetch<{ signCount: number }>("/api/v1/admin/webauthn/authenticate/verify", {
        method: "POST",
        body: JSON.stringify({
          credentialId: bufToB64u(assertion.rawId),
          clientDataJSON: bufToB64u(res.clientDataJSON),
          authenticatorData: bufToB64u(res.authenticatorData),
          signature: bufToB64u(res.signature),
        }),
      });
      pushToast({ kind: "success", title: `Asserção WebAuthn validada (signCount=${verified.signCount}).` });
      await load();
    } catch (err) {
      pushToast({ kind: "error", title: err instanceof ApiClientError ? err.message : (err as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function confirmRevoke(justification: string) {
    if (!revokeId) return;
    try {
      await apiFetch(`/api/v1/admin/webauthn/credentials/${encodeURIComponent(revokeId)}`, {
        method: "DELETE",
        body: JSON.stringify({ justification }),
      });
      pushToast({ kind: "success", title: "Autenticador revogado com trilha auditável." });
      setRevokeId(null);
      await load();
    } catch (err) {
      pushToast({ kind: "error", title: err instanceof ApiClientError ? err.message : "Falha ao revogar autenticador." });
    }
  }

  return (
    <SectionPanel
      title="Autenticadores WebAuthn (Operacional Local)"
      subtitle="TOTP permanece ativo como recuperação. Proteção de rede privada (VPN / Zero Trust / mTLS) segue pendente de infraestrutura."
    >
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <div className="min-w-56 flex-1">
          <label htmlFor="webauthn-label" className="mb-1 block text-xs font-medium text-[var(--muted-foreground)]">
            Rótulo do autenticador
          </label>
          <Input
            id="webauthn-label"
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder="Ex.: Chave Principal"
            maxLength={80}
          />
        </div>
        <Button type="button" onClick={handleRegister} disabled={busy}>
          Cadastrar autenticador
        </Button>
        <Button type="button" variant="secondary" onClick={handleAuthenticate} disabled={busy || rows.every((r) => r.revoked_at !== null)}>
          Testar autenticação
        </Button>
      </div>

      {rows.length === 0 ? (
        <p className="text-sm text-[var(--muted-foreground)]">Nenhum autenticador cadastrado.</p>
      ) : (
        <ul className="space-y-2">
          {rows.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 rounded-md border p-3 text-sm">
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-medium">{r.label ?? "Autenticador"}</span>
                  <Badge tone={r.revoked_at ? "danger" : "success"}>{r.revoked_at ? "Revogada" : "Ativa"}</Badge>
                </div>
                <p className="text-xs text-[var(--muted-foreground)]">
                  alg={r.algorithm} · signCount={r.sign_count} · criado={r.created_at.slice(0, 19)}
                </p>
              </div>
              {r.revoked_at ? null : (
                <Button type="button" variant="danger" onClick={() => setRevokeId(r.id)}>
                  Revogar
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}

      <ConfirmActionModal
        open={revokeId !== null}
        title="Revogar autenticador WebAuthn"
        description="A chave deixará de autenticar imediatamente. TOTP continuará ativo para recuperação segura."
        confirmLabel="Revogar chave"
        danger
        onCancel={() => setRevokeId(null)}
        onConfirm={confirmRevoke}
      />
    </SectionPanel>
  );
}
