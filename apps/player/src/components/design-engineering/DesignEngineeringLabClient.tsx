"use client";

import {
  Bell,
  Check,
  ChevronDown,
  Moon,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import { NobreFloatingDock } from "@/components/floating-dock/NobreFloatingDock";
import { MorphingSidebar } from "@/components/interaction-lab/MorphingSidebar";
import { MOTION_PRESETS } from "@/lib/motion";

const MODULES = [
  { id: "m1", num: "01", label: "Typography" },
  { id: "m2", num: "02", label: "Colors (OKLCH)" },
  { id: "m3", num: "03", label: "Motion" },
  { id: "m4", num: "04", label: "Navigation" },
  { id: "m5", num: "05", label: "Overlays" },
  { id: "m6", num: "06", label: "Components" },
  { id: "m7", num: "07", label: "Mobile" },
  { id: "m8", num: "08", label: "Accessibility" },
  { id: "m9", num: "09", label: "Before & After" },
] as const;

const OKLCH_SWATCHES = [
  { name: "BRONZE_300", hex: "#E4B779", oklch: "oklch(0.8060 0.0948 74.7)", varName: "--nb-bronze-300" },
  { name: "BRONZE_500", hex: "#B88245", oklch: "oklch(0.6483 0.1024 67.6)", varName: "--nb-bronze-500" },
  { name: "BRONZE_700", hex: "#7A4A1E", oklch: "oklch(0.4563 0.0873 60.0)", varName: "--nb-bronze-700" },
  { name: "GRAPHITE_950", hex: "#121212", oklch: "oklch(0.1822 0.0000 0.0)", varName: "--nb-graphite-950" },
  { name: "GRAPHITE_900", hex: "#1C1E21", oklch: "oklch(0.2342 0.0065 258.4)", varName: "--nb-graphite-900" },
  { name: "GRAPHITE_800", hex: "#25282C", oklch: "oklch(0.2754 0.0086 255.6)", varName: "--nb-graphite-800" },
  { name: "GRAPHITE_700", hex: "#34383E", oklch: "oklch(0.3392 0.0119 258.4)", varName: "--nb-graphite-700" },
  { name: "SILVER_300", hex: "#B8B8B8", oklch: "oklch(0.7826 0.0000 0.0)", varName: "--nb-silver-300" },
  { name: "IVORY", hex: "#F2EDE7", oklch: "oklch(0.9483 0.0097 72.7)", varName: "--nb-graphite-50" },
] as const;

const COMBOBOX_OPTIONS = [
  "Auditoria RBAC · Permissões",
  "CMS · Banners Institucionais",
  "Analytics · Métricas Agregadas",
  "Suporte · Fila de Anexos",
  "Segurança · Sessões e MFA",
] as const;

export function DesignEngineeringLabClient() {
  const [activeMod, setActiveMod] = useState<(typeof MODULES)[number]["id"]>("m1");
  const [light, setLight] = useState(false);
  const [reduced, setReduced] = useState(false);

  // Controles interativos do Módulo 03 (Motion)
  const [stiffness, setStiffness] = useState(180);
  const [damping, setDamping] = useState(18);
  const [springPos, setSpringPos] = useState(false);
  const [iconSwapped, setIconSwapped] = useState(false);

  // Módulo 04 (Navigation)
  const [navActive, setNavActive] = useState("home");

  // Módulo 05 & 06 (Overlays & Combobox)
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [comboQuery, setComboQuery] = useState("");
  const [comboSelected, setComboSelected] = useState<string>(COMBOBOX_OPTIONS[0]);
  const [tabularOn, setTabularOn] = useState(true);
  const [typoPreset, setTypoPreset] = useState<"nobre-sans" | "sport-bold" | "compact-ui">("nobre-sans");
  const [outerRadius, setOuterRadius] = useState(20);
  const [padSize, setPadSize] = useState(6);

  const cardBg = light ? "border-[#dfd6c9] bg-white text-[#1c1e21]" : "border-[#34383e] bg-[#1c1e21] text-[#f2ede7]";
  const surfBg = light ? "border-[#dfd6c9] bg-[#f4f1ec]" : "border-[#34383e] bg-[#25282c]";
  const muted = light ? "text-[#524c45]" : "text-[#b8b8b8]";
  const accent = light ? "text-[#7a4a1e]" : "text-[#e4b779]";

  const filteredCombo = COMBOBOX_OPTIONS.filter((o) => o.toLowerCase().includes(comboQuery.toLowerCase()));

  return (
    <div
      data-testid="design-engineering-lab"
      data-reduced-motion={reduced ? "true" : "false"}
      className={`min-h-dvh pb-16 transition-colors duration-200 ${
        light ? "bg-[#f4f1ec] text-[#1c1e21]" : "bg-[#121212] text-[#f2ede7]"
      }`}
    >
      <header className={`sticky top-0 z-30 border-b backdrop-blur-md ${light ? "border-[#dfd6c9] bg-white/92" : "border-[#34383e] bg-[#1c1e21]/92"}`}>
        <div className="mx-auto flex max-w-[1320px] flex-wrap items-center justify-between gap-3 px-4 py-3">
          <div className="flex items-center gap-2.5">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/brand/nobrebet/logo-symbol.webp" alt="NobreBet" width={30} height={30} />
            <div>
              <h1 className="text-base font-extrabold tracking-tight">NobreBet · Design Engineering Lab (02)</h1>
              <p className={`text-[11px] font-semibold ${muted}`}>
                9 módulos interativos · 63 conceitos consolidados · Ambiente isolado (DESIGN_LAB=1)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="de-theme-toggle"
              onClick={() => setLight((v) => !v)}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold ${cardBg}`}
            >
              {light ? <Moon className="h-4 w-4" aria-hidden="true" /> : <Sun className="h-4 w-4 text-[#e4b779]" aria-hidden="true" />}
              <span>{light ? "Tema Escuro" : "Tema Claro"}</span>
            </button>
            <button
              type="button"
              data-testid="de-reduced-toggle"
              aria-pressed={reduced}
              onClick={() => setReduced((v) => !v)}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3 text-xs font-bold ${
                reduced ? `border-[#b88245] bg-[#b88245]/20 ${accent}` : cardBg
              }`}
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>{reduced ? "Reduced Motion: ON" : "Reduced Motion"}</span>
            </button>
          </div>
        </div>

        {/* Rail com Fade Mask horizontal nos 9 módulos */}
        <div className="mx-auto max-w-[1320px] overflow-x-auto px-4 pb-2.5 nb-fade-mask-x">
          <div role="tablist" aria-label="Módulos do Design Engineering Lab" className="inline-flex gap-1.5">
            {MODULES.map((m) => {
              const active = activeMod === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={`de-tab-${m.id}`}
                  onClick={() => setActiveMod(m.id)}
                  className={`min-h-11 shrink-0 rounded-xl border px-3 text-xs font-bold transition-colors duration-150 ${
                    active ? "border-[#b88245] bg-[#b88245] text-[#121212]" : cardBg
                  }`}
                >
                  <span className="mr-1 font-mono">{m.num}</span>
                  {m.label}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-[1320px] px-4 py-6">
        {activeMod === "m1" && (
          <section className={`space-y-4 rounded-2xl border p-5 ${cardBg}`} data-testid="de-mod-typography">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-lg font-extrabold tracking-tight">Módulo 01 · Typography Engineering (Casa de Apostas Moderna)</h2>
              <div className="flex flex-wrap items-center gap-1.5">
                {([
                  ["nobre-sans", "Noto Sans Display"],
                  ["sport-bold", "Esportivo Uppercase"],
                  ["compact-ui", "Ubuntu UI Bold"],
                ] as const).map(([id, lbl]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setTypoPreset(id)}
                    className={`min-h-11 rounded-xl border px-3 text-xs font-bold ${
                      typoPreset === id ? "border-[#b88245] bg-[#b88245] text-[#121212]" : cardBg
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setTabularOn((v) => !v)}
                  className="min-h-11 rounded-xl border border-[#b88245] px-3 text-xs font-bold"
                >
                  tabular-nums: {tabularOn ? "ATIVO" : "DESLIGADO"}
                </button>
              </div>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              <div className={`rounded-xl border p-4 ${surfBg}`}>
                <p className={`text-[11px] font-bold uppercase tracking-wider ${accent}`}>Display Sans-Serif · Sem Serifa de Jornal</p>
                <h3
                  className={`mt-1 nb-heading-balance ${
                    typoPreset === "sport-bold"
                      ? "text-2xl font-black uppercase tracking-[0.03em]"
                      : typoPreset === "compact-ui"
                        ? "font-sans text-xl font-extrabold tracking-[-0.02em]"
                        : "text-2xl font-extrabold tracking-[-0.025em]"
                  }`}
                >
                  Experiência NobreBet com hierarquia direta e leitura instantânea
                </h3>
                <p className={`mt-2 text-sm nb-prose-readable ${muted}`}>
                  Tipografia geométrica sans-serif (Noto Sans Display + Ubuntu Sans) com peso sólido, alta legibilidade em
                  telas pequenas e números tabulares alinhados.
                </p>
              </div>
              <div className={`rounded-xl border p-4 ${surfBg}`}>
                <p className={`text-[11px] font-bold uppercase tracking-wider ${accent}`}>Números Tabulares (FCRED &amp; Backoffice)</p>
                <div className={`mt-2 space-y-1 font-mono text-base font-bold ${tabularOn ? "nb-tabular" : ""}`}>
                  <div className="flex justify-between"><span>Saldo Demonstrativo</span><span>1.111,11 FCRED</span></div>
                  <div className="flex justify-between"><span>Métrica Agregada</span><span>8.888,88 FCRED</span></div>
                  <div className="flex justify-between"><span>Timestamp UTC</span><span>2026-12-14 14:35:08</span></div>
                </div>
              </div>
            </div>
          </section>
        )}

        {activeMod === "m2" && (
          <section className={`space-y-4 rounded-2xl border p-5 ${cardBg}`} data-testid="de-mod-colors">
            <h2 className="text-lg font-extrabold">Módulo 02 · Color Engineering com OKLCH</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              {OKLCH_SWATCHES.map((s) => (
                <div key={s.name} className={`flex items-center gap-3 rounded-xl border p-3 ${surfBg}`}>
                  <span
                    className="h-12 w-12 shrink-0 rounded-xl border border-white/15"
                    style={{ background: `var(${s.varName}, ${s.hex})` }}
                  />
                  <div className="min-w-0">
                    <p className="truncate text-xs font-extrabold">{s.name}</p>
                    <p className={`font-mono text-[11px] ${muted}`}>{s.hex}</p>
                    <p className={`truncate font-mono text-[10px] ${accent}`}>{s.oklch}</p>
                  </div>
                </div>
              ))}
            </div>
            <div className="rounded-xl p-4 text-center text-xs font-extrabold text-[#121212]" style={{ background: "var(--nb-gradient-bronze)" }}>
              Gradiente Metálico interpolado em OKLCH (fallback sRGB preservado)
            </div>
          </section>
        )}

        {activeMod === "m3" && (
          <section className={`space-y-4 rounded-2xl border p-5 ${cardBg}`} data-testid="de-mod-motion">
            <h2 className="text-lg font-extrabold">Módulo 03 · Motion Design System (Parâmetros ao Vivo)</h2>
            <div className="grid gap-4 md:grid-cols-2">
              <div className={`space-y-3 rounded-xl border p-4 ${surfBg}`}>
                <label className="block text-xs font-bold">
                  Stiffness: <span className={accent}>{stiffness}</span>
                  <input type="range" min={100} max={500} value={stiffness} onChange={(e) => setStiffness(Number(e.target.value))} className="mt-1 w-full accent-[#b88245]" />
                </label>
                <label className="block text-xs font-bold">
                  Damping: <span className={accent}>{damping}</span>
                  <input type="range" min={8} max={40} value={damping} onChange={(e) => setDamping(Number(e.target.value))} className="mt-1 w-full accent-[#b88245]" />
                </label>
                <button
                  type="button"
                  data-testid="de-spring-trigger"
                  onClick={() => setSpringPos((v) => !v)}
                  className="min-h-11 rounded-xl bg-[#b88245] px-4 text-xs font-extrabold text-[#121212]"
                >
                  Disparar Spring Interrompível
                </button>
                <div className="relative h-12 overflow-hidden rounded-xl border border-[#34383e] bg-[#121212] p-1.5">
                  <motion.div
                    animate={{ x: springPos ? 220 : 0 }}
                    transition={reduced ? { duration: 0.01 } : { type: "spring", mass: 0.1, stiffness, damping }}
                    className="h-9 w-9 rounded-lg bg-gradient-to-br from-[#e4b779] to-[#b88245]"
                  />
                </div>
              </div>

              <div className={`space-y-3 rounded-xl border p-4 ${surfBg}`}>
                <p className={`text-xs font-bold ${accent}`}>Icon Blur Swap (≤ 24px · 150ms)</p>
                <button
                  type="button"
                  data-testid="de-icon-swap-btn"
                  onClick={() => setIconSwapped((v) => !v)}
                  className={`inline-flex min-h-11 items-center gap-2 rounded-xl border px-4 text-xs font-bold ${cardBg}`}
                >
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.span
                      key={iconSwapped ? "check" : "bell"}
                      {...(reduced ? {} : MOTION_PRESETS.iconBlurSwap)}
                      className="inline-flex"
                    >
                      {iconSwapped ? <Check className="h-4 w-4 text-[#e4b779]" /> : <Bell className="h-4 w-4 text-[#e4b779]" />}
                    </motion.span>
                  </AnimatePresence>
                  <span>{iconSwapped ? "Notificação lida" : "Alternar ícone com blur localizado"}</span>
                </button>
              </div>
            </div>
          </section>
        )}

        {activeMod === "m4" && (
          <section className={`space-y-4 rounded-2xl border p-5 ${cardBg}`} data-testid="de-mod-navigation">
            <h2 className="text-lg font-extrabold">Módulo 04 · Navigation (Morphing Sidebar + Nobre Floating Dock)</h2>
            <div className="grid gap-6 lg:grid-cols-2">
              <div className="flex flex-col items-center gap-3">
                <p className={`text-xs font-bold ${accent}`}>Desktop · Morphing Sidebar (Variação B Metálico)</p>
                <MorphingSidebar variant="metallic" theme={light ? "light" : "dark"} activeId={navActive} onSelect={setNavActive} reducedMotion={reduced} />
              </div>
              <div className="flex flex-col items-center justify-end gap-3">
                <p className={`text-xs font-bold ${accent}`}>Mobile · Nobre Floating Dock (Variação B Floating Glass)</p>
                <NobreFloatingDock variant="floating-glass" theme={light ? "light" : "dark"} activeId={navActive} onSelect={(id) => setNavActive(id)} reducedMotion={reduced} />
              </div>
            </div>
          </section>
        )}

        {activeMod === "m5" && (
          <section className={`space-y-4 rounded-2xl border p-5 ${cardBg}`} data-testid="de-mod-overlays">
            <h2 className="text-lg font-extrabold">Módulo 05 · Overlays &amp; Origin-Aware Animation</h2>
            <div className="relative inline-block">
              <button
                type="button"
                data-testid="de-origin-popover-btn"
                aria-expanded={popoverOpen}
                onClick={() => setPopoverOpen((v) => !v)}
                className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#b88245] px-4 text-xs font-extrabold text-[#121212]"
              >
                <span>Abrir Popover Origin-Aware</span>
                <ChevronDown className={`h-4 w-4 transition-transform ${popoverOpen ? "rotate-180" : ""}`} />
              </button>
              <AnimatePresence>
                {popoverOpen && (
                  <motion.div
                    {...(reduced ? {} : MOTION_PRESETS.originPopover)}
                    style={{ transformOrigin: "top left" }}
                    className={`absolute left-0 top-13 z-20 w-64 rounded-2xl border p-3 shadow-2xl ${cardBg}`}
                  >
                    <p className="text-xs font-extrabold">Origem sincronizada ao botão</p>
                    <p className={`mt-1 text-[11px] ${muted}`}>transform-origin: top left · 150ms ease-out · interrompível.</p>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </section>
        )}

        {activeMod === "m6" && (
          <section className={`space-y-4 rounded-2xl border p-5 ${cardBg}`} data-testid="de-mod-components">
            <h2 className="text-lg font-extrabold">Módulo 06 · Components (Combobox RBAC + Concentric Radius)</h2>
            <div className="grid gap-4 md:grid-cols-2">
              <div className={`space-y-2 rounded-xl border p-4 ${surfBg}`}>
                <p className={`text-xs font-bold ${accent}`}>Combobox Pesquisável (Backoffice)</p>
                <div className={`flex items-center gap-2 rounded-xl border px-3 ${cardBg}`}>
                  <Search className="h-4 w-4 text-[#e4b779]" aria-hidden="true" />
                  <input
                    role="combobox"
                    aria-expanded="true"
                    aria-controls="de-combo-list"
                    aria-label="Filtrar módulos administrativos"
                    value={comboQuery}
                    onChange={(e) => setComboQuery(e.target.value)}
                    placeholder="Filtrar módulo..."
                    className="min-h-11 w-full bg-transparent text-base outline-none sm:text-sm"
                  />
                </div>
                <ul id="de-combo-list" role="listbox" aria-label="Módulos administrativos" className="space-y-1">
                  {filteredCombo.map((opt) => (
                    <li key={opt} role="none">
                      <button
                        type="button"
                        role="option"
                        aria-selected={comboSelected === opt}
                        onClick={() => setComboSelected(opt)}
                        className={`flex min-h-11 w-full items-center justify-between rounded-xl px-3 text-xs font-bold ${
                          comboSelected === opt ? "bg-[#b88245]/25" : ""
                        }`}
                      >
                        <span>{opt}</span>
                        {comboSelected === opt && <Check className="h-3.5 w-3.5 text-[#e4b779]" />}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              <div className={`space-y-3 rounded-xl border p-4 ${surfBg}`}>
                <p className={`text-xs font-bold ${accent}`}>Concentric Border Radius (R_in = max(0, R_out - Pad))</p>
                <label className="block text-xs font-bold">
                  R_outer: {outerRadius}px · Padding: {padSize}px → R_inner: {Math.max(0, outerRadius - padSize)}px
                  <input aria-label="Raio externo em pixels" type="range" min={8} max={28} value={outerRadius} onChange={(e) => setOuterRadius(Number(e.target.value))} className="mt-1 w-full accent-[#b88245]" />
                </label>
                <input aria-label="Padding interno em pixels" type="range" min={2} max={14} value={padSize} onChange={(e) => setPadSize(Number(e.target.value))} className="w-full accent-[#b88245]" />
                <div className="border border-[#b88245]/60 bg-[#121212]" style={{ borderRadius: `${outerRadius}px`, padding: `${padSize}px` }}>
                  <div className="bg-[#25282c] p-3 text-center text-xs font-bold text-[#f2ede7]" style={{ borderRadius: `${Math.max(0, outerRadius - padSize)}px` }}>
                    Elemento interno perfeitamente concêntrico
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {activeMod === "m7" && (
          <section className={`space-y-3 rounded-2xl border p-5 ${cardBg}`} data-testid="de-mod-mobile">
            <h2 className="text-lg font-extrabold">Módulo 07 · Mobile UX (Safe Area, dvh &amp; Touch ≥ 44×44px)</h2>
            <p className={`text-xs nb-prose-readable ${muted}`}>
              Todos os controles interativos respeitam alvo mínimo de 44×44px, inputs ≥ 16px no mobile (anti-zoom iOS),
              altura dinâmica <code>100dvh</code> e <code>env(safe-area-inset-bottom)</code> no Nobre Floating Dock.
            </p>
          </section>
        )}

        {activeMod === "m8" && (
          <section className={`space-y-3 rounded-2xl border p-5 ${cardBg}`} data-testid="de-mod-accessibility">
            <h2 className="text-lg font-extrabold">Módulo 08 · Accessibility (WCAG 2.2 AA)</h2>
            <div className="flex items-center gap-2 rounded-xl border border-[#b88245]/50 p-3 text-xs font-bold">
              <ShieldCheck className="h-4 w-4 text-[#e4b779]" aria-hidden="true" />
              <span>Focus visible bronze, semântica ARIA, Reduced Motion e 0 violações critical/serious no axe-core.</span>
            </div>
          </section>
        )}

        {activeMod === "m9" && (
          <section className={`space-y-4 rounded-2xl border p-5 ${cardBg}`} data-testid="de-mod-before-after">
            <h2 className="text-lg font-extrabold">Módulo 09 · Before &amp; After</h2>
            <div className="grid gap-4 md:grid-cols-2">
              <div className={`rounded-xl border p-4 ${surfBg}`}>
                <p className={`text-xs font-bold uppercase ${muted}`}>Antes (Baseline)</p>
                <ul className={`mt-2 list-disc space-y-1 pl-4 text-xs ${muted}`}>
                  <li>Barra mobile quadrada colada no rodapé sem painel complementar.</li>
                  <li>Cores apenas sRGB sem escalas perceptuais OKLCH.</li>
                  <li>Animações espalhadas sem módulo de springs/presets unificado.</li>
                </ul>
              </div>
              <div className={`rounded-xl border border-[#b88245]/60 p-4 ${surfBg}`}>
                <p className={`text-xs font-bold uppercase ${accent}`}>Depois (Design Engineering 02)</p>
                <ul className="mt-2 list-disc space-y-1 pl-4 text-xs">
                  <li>Nobre Floating Dock (Floating Glass) com indicador compartilhado e menu &ldquo;Mais&rdquo;.</li>
                  <li>Escalas OKLCH exatas, tabular-nums no Backoffice e raios concêntricos.</li>
                  <li>Motion Design System modular (`src/lib/motion/`) com 100% de respeito a reduced-motion.</li>
                </ul>
              </div>
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
