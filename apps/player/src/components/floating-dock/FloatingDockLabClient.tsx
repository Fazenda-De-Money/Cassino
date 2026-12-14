"use client";

import { Moon, Sparkles, Sun } from "lucide-react";
import { useState } from "react";
import { NobreFloatingDock } from "./NobreFloatingDock";
import type { DockTheme, DockVariant } from "./dock-motion-config";

const DOCK_VARIANTS: readonly {
  readonly id: DockVariant;
  readonly code: string;
  readonly title: string;
  readonly focus: string;
  readonly summary: string;
}[] = [
  {
    id: "magic-bronze",
    code: "Variação A",
    title: "Magic Bronze",
    focus: "Magic UI · Magnificação Magnética",
    summary: "Superfície grafite fosca compacta com magnificação progressiva por distância do ponteiro, elasticidade spring e tooltips.",
  },
  {
    id: "floating-glass",
    code: "Variação B",
    title: "Floating Glass",
    focus: "Aceternity UI · Vidro Fosco Expansível",
    summary: "Cápsula flutuante em vidro fosco com painel complementar expansível ('Mais'), profundidade visual e iluminação localizada.",
  },
  {
    id: "nobre-hybrid",
    code: "Variação C (Principal)",
    title: "Nobre Hybrid",
    focus: "Fusão Completa Magic UI + Aceternity UI",
    summary: "Floating Glass + Magnetic Magnification + Touch Magnification + Shared Indicator bronze metálico + Tooltips + Menu Expansível.",
  },
] as const;

export function FloatingDockLabClient() {
  const [selectedVariant, setSelectedVariant] = useState<DockVariant>("floating-glass");
  const [compareAll, setCompareAll] = useState(false);
  const [theme, setTheme] = useState<DockTheme>("dark");
  const [reducedMotion, setReducedMotion] = useState(false);
  const [activeId, setActiveId] = useState("home");
  const [lastRoute, setLastRoute] = useState("/");

  const light = theme === "light";
  const accentText = light ? "text-[#7a4a1e]" : "text-[#e4b779]";
  const cardBg = light
    ? "border-[#dfd6c9] bg-white text-[#1c1e21]"
    : "border-[#34383e] bg-[#1c1e21] text-[#f2ede7]";
  const mutedText = light ? "text-[#524c45]" : "text-[#b8b8b8]";

  const handleSelect = (id: string, href: string) => {
    setActiveId(id);
    setLastRoute(href);
  };

  const visibleVariants = compareAll
    ? DOCK_VARIANTS
    : DOCK_VARIANTS.filter((v) => v.id === selectedVariant);

  return (
    <div
      data-testid="floating-dock-lab-root"
      data-reduced-motion={reducedMotion ? "true" : "false"}
      className={`min-h-dvh pb-16 transition-colors duration-200 ${
        light ? "bg-[#f4f1ec] text-[#1c1e21]" : "bg-[#121212] text-[#f2ede7]"
      }`}
    >
      <header
        className={`sticky top-0 z-30 border-b backdrop-blur-md ${
          light ? "border-[#dfd6c9] bg-white/92" : "border-[#34383e] bg-[#1c1e21]/92"
        }`}
      >
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/nobrebet/logo-symbol.webp" alt="NobreBet" width={30} height={30} />
            <div>
              <h1 className="text-base font-extrabold tracking-tight">
                NobreBet · Nobre Floating Dock Lab (V1)
              </h1>
              <p className={`text-[11px] font-semibold ${mutedText}`}>
                Magic UI + Aceternity UI · Laboratório isolado aguardando aprovação
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="dock-lab-mode-toggle"
              onClick={() => setCompareAll((v) => !v)}
              className="inline-flex min-h-11 items-center rounded-xl bg-[#b88245] px-3.5 text-xs font-extrabold text-[#121212]"
            >
              {compareAll ? "Focar 1 variação" : "Comparar A / B / C"}
            </button>

            <button
              type="button"
              data-testid="dock-lab-theme-toggle"
              onClick={() => setTheme((t) => (t === "dark" ? "light" : "dark"))}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold ${cardBg}`}
            >
              {light ? <Moon className="h-4 w-4" aria-hidden="true" /> : <Sun className="h-4 w-4 text-[#e4b779]" aria-hidden="true" />}
              <span>{light ? "Tema Escuro" : "Tema Claro"}</span>
            </button>

            <button
              type="button"
              data-testid="dock-lab-reduced-toggle"
              aria-pressed={reducedMotion}
              onClick={() => setReducedMotion((v) => !v)}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold ${
                reducedMotion ? `border-[#b88245] bg-[#b88245]/20 ${accentText}` : cardBg
              }`}
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>{reducedMotion ? "Movimento Reduzido: ON" : "Movimento Reduzido"}</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1280px] space-y-6 px-3 py-6 sm:px-4">
        {/* Barra de seleção rápida e estado de rota */}
        <div className={`flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-3.5 ${cardBg}`}>
          <div className="flex flex-wrap items-center gap-1.5">
            {DOCK_VARIANTS.map((v) => (
              <button
                key={v.id}
                type="button"
                data-testid={`dock-select-${v.id}`}
                onClick={() => {
                  setSelectedVariant(v.id);
                  setCompareAll(false);
                }}
                className={`min-h-11 rounded-xl border px-3 text-xs font-bold ${
                  !compareAll && selectedVariant === v.id
                    ? "border-[#b88245] bg-[#b88245] text-[#121212]"
                    : cardBg
                }`}
              >
                {v.code}: {v.title}
              </button>
            ))}
          </div>
          <p className={`text-xs font-semibold ${mutedText}`}>
            Item ativo: <strong className={accentText}>{activeId}</strong> · Rota simulada:{" "}
            <code className={accentText}>{lastRoute}</code>
          </p>
        </div>

        {/* Palco das 3 variações */}
        <div className={`grid gap-6 ${compareAll ? "lg:grid-cols-3" : "mx-auto max-w-[520px]"}`}>
          {visibleVariants.map((v) => (
            <article
              key={v.id}
              data-testid={`dock-card-${v.id}`}
              className={`flex flex-col rounded-2xl border p-4 ${cardBg}`}
            >
              <div className="mb-3">
                <span className={`text-[11px] font-extrabold uppercase tracking-wider ${accentText}`}>
                  {v.code} · {v.focus}
                </span>
                <h2 className="text-base font-extrabold">{v.title}</h2>
                <p className={`mt-1 text-xs leading-relaxed ${mutedText}`}>{v.summary}</p>
              </div>

              {/* Simulação de tela mobile NobreBet com o Floating Dock na base */}
              <div
                className={`relative flex min-h-[390px] flex-1 flex-col justify-between overflow-visible rounded-2xl border p-3 ${
                  light ? "border-[#dfd6c9] bg-[#efeae2]" : "border-[#25282c] bg-[#121212]"
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <span className={`text-xs font-extrabold ${accentText}`}>NobreBet · Prévia Mobile</span>
                    <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${cardBg}`}>
                      {activeId.toUpperCase()}
                    </span>
                  </div>
                  <div
                    className={`rounded-xl border p-3 text-xs ${
                      light ? "border-[#dfd6c9] bg-white" : "border-[#34383e] bg-[#1c1e21]"
                    }`}
                  >
                    <p className="font-bold">Passe o mouse (desktop) ou toque (mobile)</p>
                    <p className={`mt-1 text-[11px] ${mutedText}`}>
                      Teste a magnificação magnética, o indicador bronze deslizante e o botão &ldquo;Mais&rdquo;.
                    </p>
                  </div>
                </div>

                <div className="pt-10">
                  <NobreFloatingDock
                    variant={v.id}
                    theme={theme}
                    activeId={activeId}
                    onSelect={handleSelect}
                    reducedMotion={reducedMotion}
                    ariaLabel={`${v.code} — ${v.title}`}
                  />
                </div>
              </div>
            </article>
          ))}
        </div>
      </main>
    </div>
  );
}
