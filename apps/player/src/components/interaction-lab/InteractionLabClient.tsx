"use client";

import { Moon, PanelLeftClose, PanelLeftOpen, Sparkles, Sun } from "lucide-react";
import { useState } from "react";
import { MicrointeractionsShowcase } from "./MicrointeractionsShowcase";
import { MorphingSidebar, type MorphingTheme, type MorphingVariant } from "./MorphingSidebar";

const VARIANT_META: readonly {
  readonly id: MorphingVariant;
  readonly code: string;
  readonly title: string;
  readonly summary: string;
}[] = [
  {
    id: "solid",
    code: "Variação A",
    title: "Morphing Bronze Sólido",
    summary: "Indicador SVG único conectado à borda em bronze sólido (#B88245), máximo contraste e leitura imediata.",
  },
  {
    id: "metallic",
    code: "Variação B",
    title: "Morphing Bronze Metálico",
    summary: "Gradiente bronze metálico (#E4B779 → #B88245 → #7A4A1E) com filete especular na curva.",
  },
  {
    id: "glow",
    code: "Variação C",
    title: "Morphing Bronze Iluminação Difusa",
    summary: "Superfície grafite-bronze translúcida com borda iluminada e halo difuso controlado.",
  },
] as const;

export function InteractionLabClient() {
  const [tab, setTab] = useState<"sidebars" | "micro">("sidebars");
  const [theme, setTheme] = useState<MorphingTheme>("dark");
  const [collapsed, setCollapsed] = useState(false);
  const [submenuOpen, setSubmenuOpen] = useState(false);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [sharedActiveId, setSharedActiveId] = useState("home");

  const light = theme === "light";
  const accentText = light ? "text-[#7a4a1e]" : "text-[#e4b779]";

  return (
    <div
      data-testid="interaction-lab-root"
      data-reduced-motion={reducedMotion ? "true" : "false"}
      className={`min-h-dvh transition-colors duration-200 ${
        light ? "bg-[#f4f1ec] text-[#1c1e21]" : "bg-[#121212] text-[#f2ede7]"
      }`}
    >
      {/* Adaptive Header do Laboratório Isolado */}
      <header
        className={`sticky top-0 z-30 border-b backdrop-blur-md ${
          light ? "border-[#dfd6c9] bg-white/90" : "border-[#34383e] bg-[#1c1e21]/90"
        }`}
      >
        <div className="mx-auto flex max-w-[1320px] flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/nobrebet/logo-symbol.webp" alt="NobreBet" width={30} height={30} />
            <div>
              <h1 className="text-base font-extrabold tracking-tight">
                NobreBet · Interaction Lab &amp; Morphing Sidebar V1
              </h1>
              <p className={`text-[11px] font-semibold ${light ? "text-[#666058]" : "text-[#b8b8b8]"}`}>
                Ambiente isolado de homologação visual · Aguardando aprovação do proprietário
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="tablist"
              aria-label="Seções do laboratório"
              className={`inline-flex rounded-xl border p-1 ${
                light ? "border-[#dfd6c9] bg-[#f4f1ec]" : "border-[#34383e] bg-[#25282c]"
              }`}
            >
              <button
                type="button"
                role="tab"
                aria-selected={tab === "sidebars"}
                data-testid="lab-tab-sidebars"
                onClick={() => setTab("sidebars")}
                className={`min-h-9 rounded-lg px-3 text-xs font-bold ${
                  tab === "sidebars" ? "bg-[#b88245] text-[#121212]" : ""
                }`}
              >
                Morphing Sidebar (A / B / C)
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === "micro"}
                data-testid="lab-tab-micro"
                onClick={() => setTab("micro")}
                className={`min-h-9 rounded-lg px-3 text-xs font-bold ${
                  tab === "micro" ? "bg-[#b88245] text-[#121212]" : ""
                }`}
              >
                Microinterações (20 conceitos)
              </button>
            </div>

            <button
              type="button"
              data-testid="lab-toggle-theme"
              onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold ${
                light ? "border-[#dfd6c9] bg-white" : "border-[#34383e] bg-[#25282c]"
              }`}
            >
              {light ? <Moon className="h-4 w-4" aria-hidden="true" /> : <Sun className="h-4 w-4 text-[#e4b779]" aria-hidden="true" />}
              <span>{light ? "Tema Escuro" : "Tema Claro"}</span>
            </button>

            <button
              type="button"
              data-testid="lab-toggle-reduced"
              aria-pressed={reducedMotion}
              onClick={() => setReducedMotion((v) => !v)}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold ${
                reducedMotion
                  ? `border-[#b88245] bg-[#b88245]/20 ${accentText}`
                  : light
                    ? "border-[#dfd6c9] bg-white"
                    : "border-[#34383e] bg-[#25282c]"
              }`}
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>{reducedMotion ? "Movimento Reduzido: ON" : "Movimento Reduzido"}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1320px] px-4 py-6">
        {tab === "sidebars" ? (
          <div className="space-y-5">
            {/* Barra de controle sincronizado para comparar A / B / C */}
            <div
              className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5 ${
                light ? "border-[#dfd6c9] bg-white" : "border-[#34383e] bg-[#1c1e21]"
              }`}
            >
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  data-testid="lab-sync-collapse"
                  onClick={() => setCollapsed((v) => !v)}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[#b88245] px-3.5 text-xs font-extrabold text-[#121212]"
                >
                  {collapsed ? <PanelLeftOpen className="h-4 w-4" aria-hidden="true" /> : <PanelLeftClose className="h-4 w-4" aria-hidden="true" />}
                  <span>{collapsed ? "Expandir (248px)" : "Recolher (72px)"}</span>
                </button>
                <button
                  type="button"
                  data-testid="lab-sync-submenu"
                  aria-pressed={submenuOpen}
                  onClick={() => {
                    if (collapsed) setCollapsed(false);
                    setSubmenuOpen((v) => !v);
                  }}
                  className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold ${
                    submenuOpen
                      ? `border-[#b88245] bg-[#b88245]/20 ${accentText}`
                      : light
                        ? "border-[#dfd6c9] bg-[#f4f1ec]"
                        : "border-[#34383e] bg-[#25282c]"
                  }`}
                >
                  <span>{submenuOpen ? "Fechar Submenu Categorias" : "Abrir Submenu Categorias"}</span>
                </button>
              </div>
              <p className={`text-xs font-semibold ${light ? "text-[#666058]" : "text-[#b8b8b8]"}`}>
                Item ativo sincronizado: <strong className={accentText}>{sharedActiveId}</strong> · Clique em qualquer item ou use ↑/↓
              </p>
            </div>

            {/* Comparativo Lado a Lado: Variações A, B e C */}
            <div className="grid gap-6 lg:grid-cols-3">
              {VARIANT_META.map((v) => (
                <article
                  key={v.id}
                  data-testid={`variant-card-${v.id}`}
                  className={`flex flex-col rounded-2xl border p-4 ${
                    light ? "border-[#dfd6c9] bg-white" : "border-[#34383e] bg-[#18191c]"
                  }`}
                >
                  <div className="mb-3">
                    <span className={`text-[11px] font-extrabold uppercase tracking-wider ${accentText}`}>{v.code}</span>
                    <h2 className="text-base font-extrabold">{v.title}</h2>
                    <p className={`mt-1 text-xs leading-relaxed ${light ? "text-[#666058]" : "text-[#b8b8b8]"}`}>{v.summary}</p>
                  </div>

                  <div
                    className={`flex flex-1 items-start justify-center rounded-2xl border p-4 ${
                      light ? "border-[#e5ded4] bg-[#efeae2]" : "border-[#25282c] bg-[#121212]"
                    }`}
                  >
                    <MorphingSidebar
                      variant={v.id}
                      theme={theme}
                      collapsed={collapsed}
                      onCollapsedChange={setCollapsed}
                      activeId={sharedActiveId}
                      onSelect={setSharedActiveId}
                      submenuOpen={submenuOpen}
                      onSubmenuOpenChange={setSubmenuOpen}
                      reducedMotion={reducedMotion}
                      persistKey={`nb-ms-width-${v.id}`}
                      label={`${v.code} — ${v.title}`}
                    />
                  </div>
                </article>
              ))}
            </div>
          </div>
        ) : (
          <MicrointeractionsShowcase reducedMotion={reducedMotion} lightTheme={light} />
        )}
      </main>
    </div>
  );
}
