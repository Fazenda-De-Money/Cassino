"use client";

import { useState } from "react";
import { BRAND } from "@/config/brand";

const src = (id: unknown, w: number) =>
  typeof id === "string" ? `/api/v1/admin/content/assets/${id}?w=${w}` : null;

function Frame({
  img,
  w,
  label,
  payload,
}: {
  img: string | null;
  w: string;
  label: string;
  payload: Record<string, unknown>;
}) {
  return (
    <figure className="space-y-1">
      <figcaption className="text-xs text-[var(--muted-foreground)]">
        {label}
      </figcaption>
      <div
        className={`relative overflow-hidden rounded-md border bg-[var(--muted)] ${w}`}
        style={{
          aspectRatio: label.startsWith("Desktop") ? "1280 / 372" : "390 / 274",
        }}
      >
        {img ? (
          // eslint-disable-next-line @next/next/no-img-element -- preview autenticado servido pelo próprio Backoffice
          <img
            src={img}
            alt={String(payload.alt ?? "")}
            className="absolute inset-0 h-full w-full object-cover"
          />
        ) : null}
        <div className="absolute inset-0 flex flex-col justify-end gap-1 bg-gradient-to-t from-black/75 to-transparent p-3 text-white">
          {payload.kicker ? (
            <span className="text-[10px] uppercase tracking-wider">
              {String(payload.kicker)}
            </span>
          ) : null}
          <strong className="text-sm leading-tight">
            {String(payload.headline ?? "Título do banner")}
          </strong>
          <span className="line-clamp-2 text-xs opacity-90">
            {String(payload.text ?? "")}
          </span>
          {payload.ctaLabel ? (
            <span className="mt-1 w-fit rounded bg-white/90 px-2 py-0.5 text-[11px] font-semibold text-black">
              {String(payload.ctaLabel)}
            </span>
          ) : null}
        </div>
      </div>
    </figure>
  );
}

/** Preview administrativo fiel ao hero do Player (texto puro, sem HTML), em desktop e mobile. */
export function BannerPreview({
  payload,
}: {
  payload: Record<string, unknown>;
}) {
  const [mode, setMode] = useState<"both" | "desktop" | "mobile">("both");
  const desktop = src(payload.desktopAssetId, 1280);
  const mobile = src(payload.mobileAssetId, 390) ?? desktop;
  return (
    <section aria-label="Preview do banner" className="space-y-3 rounded-md border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold text-[var(--muted-foreground)]">Simulação responsiva de leitura</span>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Modo de preview do banner">
          {(
            [
              { id: "both", label: "Desktop + Mobile" },
              { id: "desktop", label: "Desktop (1280 px)" },
              { id: "mobile", label: "Mobile (390 px)" },
            ] as const
          ).map((opt) => (
            <button
              key={opt.id}
              type="button"
              aria-pressed={mode === opt.id}
              onClick={() => setMode(opt.id)}
              className={`min-h-11 rounded border px-3 text-xs font-medium ${
                mode === opt.id
                  ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]"
                  : "bg-[var(--card)] text-[var(--foreground)] hover:bg-[var(--muted)]"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>
      <div className={`grid gap-3 ${mode === "both" ? "sm:grid-cols-[2fr_1fr]" : "grid-cols-1"}`}>
        {mode !== "mobile" ? <Frame img={desktop} w="w-full" label="Desktop (1280 px)" payload={payload} /> : null}
        {mode !== "desktop" ? <Frame img={mobile} w="w-full max-w-[260px]" label="Mobile (390 px)" payload={payload} /> : null}
      </div>
    </section>
  );
}

/** Preview editorial de categoria do catálogo (sem HTML arbitrário). */
export function CategoryPreview({ payload }: { payload: Record<string, unknown> }) {
  const key = String(payload.key ?? "destaques");
  const label = String(payload.label ?? "Categoria");
  const description = String(payload.description ?? "Descrição breve da vitrine demonstrativa.");
  return (
    <section aria-label="Preview de categoria" className="space-y-2 rounded-md border p-3">
      <p className="text-xs font-semibold text-[var(--muted-foreground)]">Preview de chip e descrição no catálogo</p>
      <div className="flex flex-wrap items-center gap-3 rounded-md p-3" style={{ background: BRAND.palette.background, color: BRAND.palette.textPrimary }}>
        <span className="inline-flex min-h-11 items-center rounded-md px-4 text-sm font-semibold" style={{ background: BRAND.palette.bronzeDark, color: BRAND.palette.textPrimary }}>
          {label}
        </span>
        <div className="min-w-0 text-xs">
          <p className="font-mono opacity-80">chave: {key}</p>
          <p className="opacity-90">{description}</p>
        </div>
      </div>
    </section>
  );
}

/** Preview de capa autorizada do catálogo (4:5 + referência de licença). */
export function CoverPreview({ payload }: { payload: Record<string, unknown> }) {
  const img = src(payload.assetId, 480);
  const demoRoute = String(payload.demoRoute ?? "");
  const alt = String(payload.alt ?? "");
  const licenseRef = String(payload.licenseRef ?? "");
  return (
    <section aria-label="Preview de capa autorizada" className="flex flex-wrap items-center gap-4 rounded-md border p-3">
      <div className="relative w-28 overflow-hidden rounded-md border bg-[var(--muted)]" style={{ aspectRatio: "4 / 5" }}>
        {img ? (
          // eslint-disable-next-line @next/next/no-img-element -- preview autenticado servido pelo próprio Backoffice
          <img src={img} alt={alt || "Prévia da capa"} className="h-full w-full object-cover" />
        ) : (
          <div className="grid h-full w-full place-items-center p-2 text-center text-[11px] text-[var(--muted-foreground)]">Sem capa</div>
        )}
      </div>
      <div className="min-w-0 space-y-1 text-xs">
        <p className="font-semibold">Rota autorizada: <span className="font-mono">{demoRoute || "—"}</span></p>
        <p className="text-[var(--muted-foreground)]">Licença: <span className="font-mono">{licenseRef || "Não informada"}</span></p>
        <p className="text-[var(--muted-foreground)]">Texto alt: {alt || "Pendente"}</p>
      </div>
    </section>
  );
}

/** Preview da identidade: só arquivos oficiais e paleta autorizada; nenhuma alteração vai ao Player sem aprovação do proprietário. */
export function BrandPreview({
  payload,
}: {
  payload: Record<string, unknown>;
}) {
  const asset = (k: unknown) =>
    BRAND.assets[(k as keyof typeof BRAND.assets) ?? "symbol"] ??
    BRAND.assets.symbol;
  return (
    <section
      aria-label="Preview da identidade"
      className="flex flex-wrap items-center gap-4 rounded-md border p-3"
      style={{
        background: BRAND.palette.background,
        color: BRAND.palette.textPrimary,
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element -- asset oficial estático */}
      <img
        src={asset(payload.symbol)}
        alt="Símbolo"
        className="h-10 w-10 object-contain"
      />
      {/* eslint-disable-next-line @next/next/no-img-element -- asset oficial estático */}
      <img
        src={asset(payload.wordmark)}
        alt={BRAND.name}
        className="h-8 object-contain"
      />
      <span className="text-sm">{String(payload.tagline ?? "")}</span>
      {[payload.primaryColor, payload.accentColor].map((c, i) => (
        <span key={i} className="inline-flex items-center gap-1 text-xs">
          <span
            className="h-4 w-4 rounded border"
            style={{ background: String(c) }}
          />
          {String(c)}
        </span>
      ))}
    </section>
  );
}
