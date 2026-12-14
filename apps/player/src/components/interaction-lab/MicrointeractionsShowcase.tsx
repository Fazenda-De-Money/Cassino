"use client";

import {
  CheckCircle2,
  ChevronDown,
  Command,
  Compass,
  Gamepad2,
  Heart,
  Loader2,
  Search,
  Sparkles,
  UserCircle,
  X,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useRef, useState } from "react";
import { MOTION_EASING, MOTION_INVENTORY, MOTION_SPRING } from "@/lib/motion/tokens";

const SEGMENTS = [
  { id: "all", label: "Todos" },
  { id: "slots", label: "Slots" },
  { id: "table", label: "Mesa" },
  { id: "quick", label: "Rápidos" },
] as const;

const MOBILE_TABS = [
  { id: "home", label: "Início", Icon: Compass },
  { id: "games", label: "Jogos", Icon: Gamepad2 },
  { id: "fav", label: "Favoritos", Icon: Heart },
  { id: "account", label: "Conta", Icon: UserCircle },
] as const;

const SHORTCUTS = ["Catálogo", "Favoritos", "Recentes", "Segurança", "Suporte"] as const;

export function MicrointeractionsShowcase({
  reducedMotion,
  lightTheme,
}: {
  reducedMotion: boolean;
  lightTheme: boolean;
}) {
  const [segment, setSegment] = useState<(typeof SEGMENTS)[number]["id"]>("all");
  const [mobileTab, setMobileTab] = useState(0);
  const [expandedCard, setExpandedCard] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [paletteQuery, setPaletteQuery] = useState("");
  const [btnState, setBtnState] = useState<"idle" | "loading" | "success">("idle");
  const [toasts, setToasts] = useState<{ id: number; text: string }[]>([]);
  const [pinned, setPinned] = useState<string[]>(["Catálogo", "Segurança"]);
  const [showSkeleton, setShowSkeleton] = useState(false);

  const sheetTriggerRef = useRef<HTMLButtonElement | null>(null);
  const sheetCloseRef = useRef<HTMLButtonElement | null>(null);
  const paletteInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setPaletteOpen((v) => !v);
      } else if (e.key === "Escape") {
        if (paletteOpen) setPaletteOpen(false);
        if (sheetOpen) {
          setSheetOpen(false);
          sheetTriggerRef.current?.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [paletteOpen, sheetOpen]);

  useEffect(() => {
    if (sheetOpen) sheetCloseRef.current?.focus();
  }, [sheetOpen]);

  useEffect(() => {
    if (paletteOpen) paletteInputRef.current?.focus();
  }, [paletteOpen]);

  const triggerToast = (text: string) => {
    const id = Date.now() + Math.floor(Math.random() * 1000);
    setToasts((prev) => [{ id, text }, ...prev].slice(0, 3));
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  };

  const triggerAction = () => {
    if (btnState === "loading") return;
    setBtnState("loading");
    setTimeout(() => {
      setBtnState("success");
      triggerToast("Preferência salva localmente (demonstração).");
      setTimeout(() => setBtnState("idle"), 1600);
    }, 650);
  };

  const toggleShortcut = (name: string) => {
    setPinned((prev) => (prev.includes(name) ? prev.filter((i) => i !== name) : [...prev, name]));
  };

  const cardBg = lightTheme
    ? "border-[#dfd6c9] bg-white text-[#1c1e21]"
    : "border-[#34383e] bg-[#1c1e21] text-[#f2ede7]";
  const surfaceBg = lightTheme ? "bg-[#f4f1ec] border-[#dfd6c9]" : "bg-[#25282c] border-[#34383e]";
  const mutedText = lightTheme ? "text-[#666058]" : "text-[#b8b8b8]";

  const filteredCommands = SHORTCUTS.filter((s) => s.toLowerCase().includes(paletteQuery.toLowerCase()));

  return (
    <div className="space-y-6" data-testid="microinteractions-showcase">
      <div className="grid gap-4 md:grid-cols-2">
        {/* 1. Button Press Feedback + States + Toast */}
        <section className={`rounded-2xl border p-4 ${cardBg}`}>
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold">01 · Button Press Feedback &amp; Estados (100ms)</h3>
            <span className={`text-[11px] font-semibold ${mutedText}`}>Antes vs Depois</span>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className={`rounded-xl border p-3 ${surfaceBg}`}>
              <p className={`mb-2 text-[11px] font-bold uppercase ${mutedText}`}>Antes (estático)</p>
              <button
                type="button"
                className="min-h-11 w-full rounded-xl bg-[#34383e] px-3 text-xs font-bold text-[#f2ede7]"
              >
                Confirmar
              </button>
            </div>
            <div className={`rounded-xl border p-3 ${surfaceBg}`}>
              <p className="mb-2 text-[11px] font-bold uppercase text-[#e4b779]">Depois (NobreBet)</p>
              <button
                type="button"
                data-testid="lab-press-btn"
                onClick={triggerAction}
                className="inline-flex min-h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-gradient-to-r from-[#e4b779] via-[#c69152] to-[#b88245] px-3 text-xs font-extrabold text-[#121212] transition-transform duration-100 active:scale-[0.97]"
              >
                {btnState === "loading" ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Salvando...</span>
                  </>
                ) : btnState === "success" ? (
                  <>
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>Confirmado</span>
                  </>
                ) : (
                  <span>Confirmar ação</span>
                )}
              </button>
            </div>
          </div>
        </section>

        {/* 2. Segmented Control + Sliding Active Indicator */}
        <section className={`rounded-2xl border p-4 ${cardBg}`}>
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold">11 &amp; 20 · Segmented Control Deslizante (220ms)</h3>
            <span className={`text-[11px] font-semibold ${mutedText}`}>Spring interrompível</span>
          </div>
          <div
            role="tablist"
            aria-label="Filtro de categorias"
            className={`relative grid grid-cols-4 gap-1 rounded-xl border p-1 ${surfaceBg}`}
          >
            {SEGMENTS.map((seg) => {
              const active = segment === seg.id;
              return (
                <button
                  key={seg.id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={`lab-segment-${seg.id}`}
                  onClick={() => setSegment(seg.id)}
                  className={`relative z-10 min-h-11 rounded-lg px-2 text-xs font-bold transition-colors duration-150 ${
                    active ? "text-[#121212]" : mutedText
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="nb-lab-segment-pill"
                      transition={reducedMotion ? { duration: 0.01 } : MOTION_SPRING.indicator}
                      className="absolute inset-0 -z-10 rounded-lg bg-gradient-to-r from-[#e4b779] to-[#b88245]"
                    />
                  )}
                  {seg.label}
                </button>
              );
            })}
          </div>
        </section>

        {/* 3. Mobile Bottom Nav Preview */}
        <section className={`rounded-2xl border p-4 ${cardBg}`}>
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold">03 &amp; 08 · Menu Mobile (44×44px + Glow Bronze)</h3>
            <span className={`text-[11px] font-semibold ${mutedText}`}>Fitts&apos;s Law</span>
          </div>
          <div className={`relative rounded-2xl border px-2 py-2 ${surfaceBg}`}>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute top-0 left-2 h-[2.5px] rounded-full bg-[#e4b779] transition-transform duration-[220ms]"
              style={{
                width: "calc((100% - 16px) / 4)",
                transform: `translateX(${mobileTab * 100}%)`,
              }}
            />
            <div className="grid grid-cols-4 gap-1">
              {MOBILE_TABS.map(({ id, label, Icon }, idx) => {
                const active = mobileTab === idx;
                return (
                  <button
                    key={id}
                    type="button"
                    data-testid={`lab-mobile-tab-${id}`}
                    aria-pressed={active}
                    onClick={() => setMobileTab(idx)}
                    className={`flex min-h-11 min-w-11 flex-col items-center justify-center gap-0.5 rounded-xl text-[11px] font-bold transition-transform duration-100 active:scale-[0.97] ${
                      active ? "bg-[#b88245]/20 text-[#e4b779]" : mutedText
                    }`}
                  >
                    <Icon
                      aria-hidden="true"
                      className={`h-4 w-4 ${active ? "drop-shadow-[0_0_6px_rgba(228,183,121,0.55)]" : ""}`}
                    />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* 4. Expandable Card + Mask Reveal + Staggered Animation */}
        <section className={`rounded-2xl border p-4 ${cardBg}`}>
          <div className="mb-3 flex items-center justify-between gap-2">
            <h3 className="text-sm font-extrabold">02, 05 &amp; 18 · Card Expansível + Stagger (240ms)</h3>
            <button
              type="button"
              data-testid="lab-expand-card-btn"
              aria-expanded={expandedCard}
              onClick={() => setExpandedCard((v) => !v)}
              className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-[#b88245]/60 px-3 text-xs font-bold text-[#e4b779]"
            >
              <span>{expandedCard ? "Recolher" : "Expandir"}</span>
              <ChevronDown
                aria-hidden="true"
                className={`h-4 w-4 transition-transform duration-[240ms] ${expandedCard ? "rotate-180" : ""}`}
              />
            </button>
          </div>
          <AnimatePresence initial={false}>
            {expandedCard && (
              <motion.div
                initial={reducedMotion ? false : { height: 0, opacity: 0 }}
                animate={{ height: "auto", opacity: 1 }}
                exit={reducedMotion ? undefined : { height: 0, opacity: 0 }}
                transition={reducedMotion ? { duration: 0.01 } : { duration: 0.24, ease: MOTION_EASING.standard }}
                className="overflow-hidden"
              >
                <div className="grid grid-cols-3 gap-2 pt-1">
                  {["Segurança", "Privacidade", "Suporte"].map((item, idx) => (
                    <motion.div
                      key={item}
                      initial={reducedMotion ? false : { opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={reducedMotion ? { duration: 0.01 } : { delay: idx * 0.04, duration: 0.18 }}
                      className={`rounded-xl border px-2.5 py-2 text-center text-xs font-bold ${surfaceBg}`}
                    >
                      {item}
                    </motion.div>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </section>

        {/* 5. Bottom Sheet + Command Palette + Skeleton */}
        <section className={`rounded-2xl border p-4 ${cardBg}`}>
          <h3 className="mb-3 text-sm font-extrabold">06, 12, 14 &amp; 17 · Bottom Sheet, Command Palette &amp; Skeleton</h3>
          <div className="flex flex-wrap gap-2">
            <button
              ref={sheetTriggerRef}
              type="button"
              data-testid="lab-open-sheet-btn"
              onClick={() => setSheetOpen(true)}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#b88245] bg-[#b88245]/20 px-3.5 text-xs font-bold text-[#e4b779]"
            >
              <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
              Abrir Bottom Sheet
            </button>
            <button
              type="button"
              data-testid="lab-open-palette-btn"
              onClick={() => setPaletteOpen(true)}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold ${surfaceBg}`}
            >
              <Command className="h-3.5 w-3.5 text-[#e4b779]" aria-hidden="true" />
              Command Palette (⌘K)
            </button>
            <button
              type="button"
              data-testid="lab-toggle-skeleton-btn"
              aria-pressed={showSkeleton}
              onClick={() => setShowSkeleton((v) => !v)}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-xl border px-3.5 text-xs font-bold ${surfaceBg}`}
            >
              {showSkeleton ? "Mostrar conteúdo" : "Simular Skeleton"}
            </button>
          </div>
          {showSkeleton && (
            <div className="mt-3 grid grid-cols-3 gap-2" aria-label="Carregando conteúdo">
              <div className="h-12 animate-pulse rounded-xl bg-[#34383e]/55" />
              <div className="h-12 animate-pulse rounded-xl bg-[#34383e]/55" />
              <div className="h-12 animate-pulse rounded-xl bg-[#34383e]/55" />
            </div>
          )}
        </section>

        {/* 6. User-selected Shortcuts + Hick's Law */}
        <section className={`rounded-2xl border p-4 ${cardBg}`}>
          <h3 className="mb-2 text-sm font-extrabold">07 &amp; 09 · Atalhos Selecionáveis (Hick&apos;s Law)</h3>
          <p className={`mb-3 text-xs ${mutedText}`}>Fixe até 5 atalhos prioritários na barra rápida:</p>
          <div className="flex flex-wrap gap-1.5">
            {SHORTCUTS.map((name) => {
              const active = pinned.includes(name);
              return (
                <button
                  key={name}
                  type="button"
                  aria-pressed={active}
                  onClick={() => toggleShortcut(name)}
                  className={`min-h-11 rounded-xl border px-3 text-xs font-bold transition-all duration-150 active:scale-[0.97] ${
                    active
                      ? "border-[#e4b779] bg-[#b88245]/25 text-[#e4b779]"
                      : `${surfaceBg} ${mutedText}`
                  }`}
                >
                  {active ? `★ ${name}` : name}
                </button>
              );
            })}
          </div>
        </section>
      </div>

      {/* Inventário dos 20 conceitos */}
      <section className={`rounded-2xl border p-4 ${cardBg}`}>
        <h3 className="mb-3 text-sm font-extrabold">Inventário do Motion Design System (20 conceitos · Teto habitual ≤ 400ms)</h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className={`border-b ${lightTheme ? "border-[#dfd6c9]" : "border-[#34383e]"}`}>
                <th className="py-2 pr-3 font-bold">#</th>
                <th className="py-2 pr-3 font-bold">Conceito</th>
                <th className="py-2 pr-3 font-bold">Duração</th>
                <th className="py-2 pr-3 font-bold">Curva / Regra</th>
                <th className="py-2 font-bold">Movimento Reduzido</th>
              </tr>
            </thead>
            <tbody>
              {MOTION_INVENTORY.map((item) => (
                <tr key={item.id} className={`border-b last:border-0 ${lightTheme ? "border-[#eee7dc]" : "border-[#25282c]"}`}>
                  <td className="py-1.5 pr-3 font-mono font-bold text-[#e4b779]">{item.id}</td>
                  <td className="py-1.5 pr-3 font-semibold">{item.concept}</td>
                  <td className="py-1.5 pr-3 font-mono">{item.durationMs}ms</td>
                  <td className={`py-1.5 pr-3 font-mono text-[11px] ${mutedText}`}>{item.easing}</td>
                  <td className={`py-1.5 text-[11px] ${mutedText}`}>{item.reducedMotionBehavior}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Bottom Sheet com Backdrop Dimming */}
      <AnimatePresence>
        {sheetOpen && (
          <motion.div
            initial={reducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reducedMotion ? undefined : { opacity: 0 }}
            transition={{ duration: reducedMotion ? 0.01 : 0.2 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) {
                setSheetOpen(false);
                sheetTriggerRef.current?.focus();
              }
            }}
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/65 p-3 sm:items-center"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-labelledby="nb-sheet-title"
              data-testid="lab-bottom-sheet"
              initial={reducedMotion ? false : { y: 28, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              exit={reducedMotion ? undefined : { y: 28, opacity: 0 }}
              transition={reducedMotion ? { duration: 0.01 } : MOTION_SPRING.sheet}
              className={`w-full max-w-md rounded-2xl border p-4 shadow-2xl ${cardBg}`}
            >
              <div className="mb-2 flex items-center justify-between">
                <h4 id="nb-sheet-title" className="text-base font-extrabold">Bottom Sheet NobreBet</h4>
                <button
                  ref={sheetCloseRef}
                  type="button"
                  aria-label="Fechar Bottom Sheet"
                  onClick={() => {
                    setSheetOpen(false);
                    sheetTriggerRef.current?.focus();
                  }}
                  className={`inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border ${surfaceBg}`}
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
              <p className={`text-xs leading-relaxed ${mutedText}`}>
                Backdrop dimming moderado (65%), retorno de foco garantido ao fechar e suporte a Escape.
              </p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Command Palette */}
      <AnimatePresence>
        {paletteOpen && (
          <motion.div
            initial={reducedMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reducedMotion ? undefined : { opacity: 0 }}
            transition={{ duration: reducedMotion ? 0.01 : 0.16 }}
            onClick={(e) => {
              if (e.target === e.currentTarget) setPaletteOpen(false);
            }}
            className="fixed inset-0 z-50 flex items-start justify-center bg-black/65 px-3 pt-20"
          >
            <motion.div
              role="dialog"
              aria-modal="true"
              aria-label="Paleta de comandos rápida"
              data-testid="lab-command-palette"
              initial={reducedMotion ? false : { scale: 0.97, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={reducedMotion ? undefined : { scale: 0.97, opacity: 0 }}
              transition={{ duration: reducedMotion ? 0.01 : 0.18 }}
              className={`w-full max-w-md rounded-2xl border p-3 shadow-2xl ${cardBg}`}
            >
              <div className={`flex items-center gap-2 rounded-xl border px-3 ${surfaceBg}`}>
                <Search className="h-4 w-4 text-[#e4b779]" aria-hidden="true" />
                <input
                  ref={paletteInputRef}
                  value={paletteQuery}
                  onChange={(e) => setPaletteQuery(e.target.value)}
                  placeholder="Ir para rota autorizada..."
                  className="min-h-11 w-full bg-transparent text-sm outline-none"
                />
                <button
                  type="button"
                  aria-label="Fechar paleta"
                  onClick={() => setPaletteOpen(false)}
                  className="text-xs font-bold text-[#b8b8b8]"
                >
                  ESC
                </button>
              </div>
              <div className="mt-2 flex flex-col gap-1">
                {filteredCommands.map((cmd) => (
                  <button
                    key={cmd}
                    type="button"
                    onClick={() => {
                      triggerToast(`Atalho selecionado: ${cmd}`);
                      setPaletteOpen(false);
                    }}
                    className={`flex min-h-11 items-center justify-between rounded-xl px-3 text-xs font-bold hover:bg-[#b88245]/20 ${mutedText}`}
                  >
                    <span>{cmd}</span>
                    <span className="text-[10px] text-[#e4b779]">Enter</span>
                  </button>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Toasts */}
      <div
        aria-live="polite"
        className="pointer-events-none fixed right-4 bottom-4 z-50 flex flex-col gap-2"
      >
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              initial={reducedMotion ? false : { opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reducedMotion ? undefined : { opacity: 0, y: 12 }}
              transition={{ duration: reducedMotion ? 0.01 : 0.22 }}
              className="pointer-events-auto rounded-xl border border-[#b88245]/70 bg-[#1c1e21] px-3.5 py-2.5 text-xs font-bold text-[#f2ede7] shadow-xl"
            >
              {t.text}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  );
}
