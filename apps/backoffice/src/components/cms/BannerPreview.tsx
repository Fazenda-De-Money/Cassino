"use client";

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
  const desktop = src(payload.desktopAssetId, 1280);
  const mobile = src(payload.mobileAssetId, 390) ?? desktop;
  return (
    <section
      aria-label="Preview do banner"
      className="grid gap-3 rounded-md border p-3 sm:grid-cols-[2fr_1fr]"
    >
      <Frame
        img={desktop}
        w="w-full"
        label="Desktop (1280 px)"
        payload={payload}
      />
      <Frame
        img={mobile}
        w="w-full max-w-[260px]"
        label="Mobile (390 px)"
        payload={payload}
      />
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
        background: BRAND.palette.obsidian,
        color: BRAND.palette.offWhite,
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
