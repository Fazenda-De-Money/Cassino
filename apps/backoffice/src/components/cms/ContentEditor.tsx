"use client";

import { useState } from "react";
import { useToast } from "@/components/providers/ToastProvider";
import { Button, Input, Select, Textarea } from "@/components/ui/primitives";
import { ApiClientError, apiFetch, readCookie } from "@/lib/client/api";
import { CONTENT_TYPES, type ContentType } from "@/lib/cms/constants";
import { BannerPreview, BrandPreview, CategoryPreview, CoverPreview } from "./BannerPreview";
import { FIELDS, TYPE_LABELS, cleanPayload, defaultPayload } from "./fields";

export interface EditableVersion {
  title: string;
  description: string;
  position: number;
  payload: Record<string, unknown>;
  schedule_start: string | null;
  schedule_end: string | null;
}

const toLocal = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() - new Date().getTimezoneOffset() * 60_000).toISOString().slice(0, 16) : "");
const toIso = (local: string) => (local ? new Date(local).toISOString() : null);

function errorText(err: unknown): string {
  if (err instanceof ApiClientError) {
    const issues = err.details?.issues;
    return issues?.length ? `${err.message} ${issues.map((i) => `${i.path}: ${i.message}`).join(" · ")}` : err.message;
  }
  return "Falha inesperada.";
}

/** Upload multipart (apiFetch força JSON); CSRF enviado no cabeçalho como nas demais mutações. */
async function uploadAsset(file: File, role: string, provenance: string, licenseRef: string) {
  const form = new FormData();
  form.set("file", file);
  form.set("role", role);
  form.set("provenance", provenance);
  if (licenseRef) form.set("licenseRef", licenseRef);
  const res = await fetch("/api/v1/admin/content/assets", { method: "POST", body: form, credentials: "same-origin", headers: { "x-csrf-token": readCookie("cz_admin_csrf") } });
  const body = (await res.json()) as { asset?: { id: string }; error?: { message: string } };
  if (!res.ok || !body.asset) throw new Error(body.error?.message ?? "Falha no envio.");
  return body.asset.id;
}

export function ContentEditor({
  itemId,
  initialType,
  version,
  readOnly,
  onSaved,
  onCancel,
}: {
  itemId: string | null;
  initialType: ContentType;
  version: EditableVersion | null;
  readOnly: boolean;
  onSaved: (id: string) => void;
  onCancel: () => void;
}) {
  const { pushToast } = useToast();
  const [type, setType] = useState<ContentType>(initialType);
  const [title, setTitle] = useState(version?.title ?? "");
  const [description, setDescription] = useState(version?.description ?? "");
  const [position, setPosition] = useState(version?.position ?? 0);
  const [start, setStart] = useState(toLocal(version?.schedule_start ?? null));
  const [end, setEnd] = useState(toLocal(version?.schedule_end ?? null));
  const [payload, setPayload] = useState<Record<string, unknown>>(version?.payload ?? defaultPayload(initialType));
  const [reason, setReason] = useState("");
  const [provenance, setProvenance] = useState(initialType === "cover" ? "licensed" : "own-production");
  const [licenseRef, setLicenseRef] = useState("");
  const [busy, setBusy] = useState(false);

  const set = (k: string, v: unknown) => setPayload((p) => ({ ...p, [k]: v }));

  async function onUpload(key: string, role: string, file: File | undefined) {
    if (!file) return;
    setBusy(true);
    try {
      set(key, await uploadAsset(file, role, provenance, licenseRef));
      pushToast({ kind: "success", title: "Imagem validada e otimizada" });
    } catch (err) {
      pushToast({ kind: "error", title: err instanceof Error ? err.message : "Falha no envio." });
    } finally {
      setBusy(false);
    }
  }

  async function save() {
    setBusy(true);
    try {
      const body = { title, description, position, payload: cleanPayload(type, payload), schedule: { startAt: toIso(start), endAt: toIso(end) }, ...(reason ? { reason } : {}) };
      const res = itemId
        ? await apiFetch<{ item: { id: string } }>(`/api/v1/admin/content/items/${itemId}`, { method: "PUT", body: JSON.stringify(body) })
        : await apiFetch<{ item: { id: string } }>("/api/v1/admin/content/items", { method: "POST", body: JSON.stringify({ ...body, type }) });
      pushToast({ kind: "success", title: "Rascunho salvo" });
      onSaved(res.item.id);
    } catch (err) {
      pushToast({ kind: "error", title: errorText(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); void save(); }} aria-label="Editor de conteúdo">
      <fieldset disabled={readOnly || busy} className="grid gap-3 sm:grid-cols-2">
        <label className="text-sm">Tipo
          <Select value={type} disabled={!!itemId} onChange={(e) => { const t = e.target.value as ContentType; setType(t); setPayload(defaultPayload(t)); }}>
            {CONTENT_TYPES.map((t) => <option key={t} value={t}>{TYPE_LABELS[t]}</option>)}
          </Select>
        </label>
        <label className="text-sm">Posição (ordenação)
          <Input type="number" min={0} max={999} value={position} onChange={(e) => setPosition(Number(e.target.value))} />
        </label>
        <label className="text-sm sm:col-span-2">Título (interno)
          <Input required minLength={3} maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label className="text-sm sm:col-span-2">Descrição (interna)
          <Input maxLength={240} value={description} onChange={(e) => setDescription(e.target.value)} />
        </label>
        <label className="text-sm">Início do agendamento (opcional)
          <Input type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} />
        </label>
        <label className="text-sm">Fim do agendamento (opcional)
          <Input type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} />
        </label>

        {FIELDS[type].map((f) => (
          <div key={f.key} className={f.kind === "textarea" || f.kind === "links" || f.kind === "asset" ? "sm:col-span-2" : ""}>
            {f.kind === "select" ? (
              <label className="text-sm">{f.label}
                <Select value={String(payload[f.key] ?? "")} onChange={(e) => set(f.key, e.target.value)}>
                  {f.options.map((o) => <option key={o} value={o}>{o}</option>)}
                </Select>
              </label>
            ) : f.kind === "asset" ? (
              <div className="space-y-1 text-sm">
                <span>{f.label}{f.optional ? " (opcional)" : ""}</span>
                <div className="grid gap-2 sm:grid-cols-3">
                  <Select aria-label="Proveniência" value={provenance} onChange={(e) => setProvenance(e.target.value)}>
                    <option value="own-production">Produção própria</option>
                    <option value="licensed">Licenciada (exige LIC-...)</option>
                  </Select>
                  <Input aria-label="Referência de licença" placeholder="LIC-..." value={licenseRef} onChange={(e) => setLicenseRef(e.target.value)} />
                  <Input aria-label={`Enviar ${f.label}`} type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => void onUpload(f.key, f.role, e.target.files?.[0])} />
                </div>
                <p className="font-mono text-xs text-[var(--muted-foreground)]">{payload[f.key] ? `Selecionada: ${String(payload[f.key])}` : "Nenhuma imagem."}</p>
              </div>
            ) : f.kind === "links" ? (
              <label className="text-sm">{f.label} — uma por linha: Rótulo|/caminho
                <Textarea
                  value={((payload.links as { label: string; href: string }[]) ?? []).map((l) => `${l.label}|${l.href}`).join("\n")}
                  onChange={(e) => set("links", e.target.value.split("\n").filter(Boolean).slice(0, 6).map((line) => { const [label = "", href = ""] = line.split("|"); return { label: label.trim(), href: href.trim() }; }))}
                />
              </label>
            ) : (
              <label className="text-sm">{f.label}{f.optional ? " (opcional)" : ""}
                {f.kind === "textarea" ? (
                  <Textarea maxLength={f.max} value={String(payload[f.key] ?? "")} onChange={(e) => set(f.key, e.target.value)} />
                ) : (
                  <Input maxLength={f.max} value={String(payload[f.key] ?? "")} onChange={(e) => set(f.key, e.target.value)} />
                )}
                {f.hint ? <span className="mt-1 block text-xs text-[var(--muted-foreground)]">{f.hint}</span> : null}
              </label>
            )}
          </div>
        ))}
        <label className="text-sm sm:col-span-2">Justificativa da alteração (opcional, vai para a auditoria)
          <Input maxLength={240} value={reason} onChange={(e) => setReason(e.target.value)} />
        </label>
      </fieldset>

      {type === "banner" ? (
        <BannerPreview payload={payload} />
      ) : type === "brand" ? (
        <BrandPreview payload={payload} />
      ) : type === "category" ? (
        <CategoryPreview payload={payload} />
      ) : type === "cover" ? (
        <CoverPreview payload={payload} />
      ) : null}

      <div className="flex flex-wrap gap-2">
        {!readOnly ? <Button type="submit" disabled={busy}>{busy ? "Salvando…" : "Salvar rascunho"}</Button> : null}
        <Button type="button" variant="ghost" onClick={onCancel}>Fechar editor</Button>
      </div>
    </form>
  );
}
