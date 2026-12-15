"use client";

import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Gamepad2,
  Heart,
  HelpCircle,
  Home,
  LayoutGrid,
  Settings,
  ShieldCheck,
  User,
} from "lucide-react";
import { AnimatePresence, motion, useMotionValue, useSpring, useTransform } from "motion/react";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import { MOTION_EASING, MOTION_SPRING } from "@/lib/motion/tokens";
import "./morphing-sidebar.css";

export type MorphingVariant = "solid" | "metallic" | "glow";
export type MorphingTheme = "dark" | "light";

export interface MorphingSidebarProps {
  variant: MorphingVariant;
  theme?: MorphingTheme;
  collapsed?: boolean;
  onCollapsedChange?: (next: boolean) => void;
  activeId?: string;
  onSelect?: (id: string) => void;
  submenuOpen?: boolean;
  onSubmenuOpenChange?: (next: boolean) => void;
  reducedMotion?: boolean;
  persistKey?: string;
  label?: string;
  embedded?: boolean;
  onSelectSubcategory?: (subHref: string) => void;
}

interface NavEntry {
  readonly id: string;
  readonly label: string;
  readonly href: string;
  readonly Icon: typeof Home;
  readonly children?: readonly { readonly id: string; readonly label: string; readonly href: string }[];
}

export const NOBREBET_SIDEBAR_ITEMS: readonly NavEntry[] = [
  { id: "home", label: "Início", href: "/", Icon: Home },
  { id: "catalog", label: "Catálogo", href: "/catalog", Icon: LayoutGrid },
  {
    id: "categories",
    label: "Categorias",
    href: "/catalog?view=categories",
    Icon: Gamepad2,
    children: [
      { id: "cat-slots", label: "Slots", href: "/catalog?cat=slots" },
      { id: "cat-table", label: "Mesa e clássicos", href: "/catalog?cat=table" },
      { id: "cat-other", label: "Outros formatos", href: "/catalog?cat=other" },
    ],
  },
  { id: "favorites", label: "Favoritos", href: "/favorites", Icon: Heart },
  { id: "recent", label: "Recentes", href: "/recent", Icon: Clock },
  { id: "account", label: "Minha conta", href: "/account", Icon: User },
  { id: "security", label: "Segurança", href: "/account/security", Icon: ShieldCheck },
  { id: "settings", label: "Configurações", href: "/account/preferences", Icon: Settings },
  { id: "support", label: "Suporte", href: "/account/support", Icon: HelpCircle },
];

const EXPANDED_W = 248;
const COLLAPSED_W = 72;
const ITEM_H = 46;
const CURVE_R = 14;

/** Preserva a última posição vertical do indicador entre trocas de rota no shell oficial. */
let lastEmbeddedIndicatorY: number | null = null;

/**
 * Gera o path SVG único do indicador ativo conectado à borda direita da sidebar,
 * com curvas côncavas superior e inferior contínuas.
 */
function buildMorphPath(y: number, width: number, collapsed: boolean, stretch = 0): string {
  const w = Math.max(54, width);
  const left = 0;
  const r = Math.min(CURVE_R, collapsed ? 11 : 14);
  const top = y - stretch * 0.5;
  const h = ITEM_H + stretch;
  const bottom = top + h;
  const fillet = Math.min(12, r);
  return [
    `M ${w} ${top - fillet}`,
    `Q ${w} ${top} ${w - fillet} ${top}`,
    `L ${left + r} ${top}`,
    `Q ${left} ${top} ${left} ${top + r}`,
    `L ${left} ${bottom - r}`,
    `Q ${left} ${bottom} ${left + r} ${bottom}`,
    `L ${w - fillet} ${bottom}`,
    `Q ${w} ${bottom} ${w} ${bottom + fillet}`,
    `Z`,
  ].join(" ");
}

export function MorphingSidebar({
  variant,
  theme = "dark",
  collapsed: controlledCollapsed,
  onCollapsedChange,
  activeId: controlledActiveId,
  onSelect,
  submenuOpen: controlledSubmenuOpen,
  onSubmenuOpenChange,
  reducedMotion = false,
  persistKey,
  label = "Navegação principal NobreBet",
  embedded = false,
  onSelectSubcategory,
}: MorphingSidebarProps) {
  const uid = useId().replace(/:/g, "");
  const [internalCollapsedOverride, setInternalCollapsedOverride] = useState<boolean | null>(null);
  const [internalActive, setInternalActive] = useState("home");
  const [activeSubId, setActiveSubId] = useState<string | null>(null);
  const [internalSubmenuOpen, setInternalSubmenuOpen] = useState(false);
  const [listWidth, setListWidth] = useState(EXPANDED_W - 10);

  const persistedCollapsed = useSyncExternalStore(
    useCallback(
      (cb: () => void) => {
        if (typeof window === "undefined") return () => {};
        window.addEventListener("storage", cb);
        return () => window.removeEventListener("storage", cb);
      },
      [],
    ),
    () => {
      if (!persistKey) return false;
      try {
        return window.localStorage.getItem(persistKey) === "1";
      } catch {
        return false;
      }
    },
    () => false,
  );

  const collapsed = controlledCollapsed ?? internalCollapsedOverride ?? persistedCollapsed;
  const activeId = controlledActiveId ?? internalActive;
  const submenuOpen = controlledSubmenuOpen ?? internalSubmenuOpen;

  const listRef = useRef<HTMLUListElement | null>(null);
  const itemRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const hasMeasuredRef = useRef(false);

  const setCollapsed = useCallback(
    (next: boolean) => {
      if (controlledCollapsed === undefined) setInternalCollapsedOverride(next);
      onCollapsedChange?.(next);
      if (persistKey) {
        try {
          window.localStorage.setItem(persistKey, next ? "1" : "0");
        } catch {
          // ignora restrição de storage
        }
      }
    },
    [controlledCollapsed, onCollapsedChange, persistKey],
  );

  const setSubmenu = useCallback(
    (next: boolean) => {
      if (controlledSubmenuOpen === undefined) setInternalSubmenuOpen(next);
      onSubmenuOpenChange?.(next);
    },
    [controlledSubmenuOpen, onSubmenuOpenChange],
  );

  const initialY = embedded && lastEmbeddedIndicatorY !== null ? lastEmbeddedIndicatorY : 0;
  const targetY = useMotionValue(initialY);
  const springY = useSpring(targetY, reducedMotion ? { stiffness: 2000, damping: 200 } : MOTION_SPRING.indicator);

  const measureActive = useCallback(() => {
    const listEl = listRef.current;
    const btnEl = itemRefs.current[activeId];
    if (!listEl || !btnEl) return;
    const listRect = listEl.getBoundingClientRect();
    const btnRect = btnEl.getBoundingClientRect();
    const nextY = btnRect.top - listRect.top;
    setListWidth(Math.max(54, Math.round(listRect.width)));
    if (!hasMeasuredRef.current) {
      hasMeasuredRef.current = true;
      if (embedded && lastEmbeddedIndicatorY !== null && Math.abs(lastEmbeddedIndicatorY - nextY) > 1 && !reducedMotion) {
        targetY.jump(lastEmbeddedIndicatorY);
        springY.jump(lastEmbeddedIndicatorY);
        targetY.set(nextY);
      } else {
        targetY.jump(nextY);
        springY.jump(nextY);
      }
    } else if (reducedMotion) {
      targetY.jump(nextY);
      springY.jump(nextY);
    } else {
      targetY.set(nextY);
    }
    if (embedded) lastEmbeddedIndicatorY = nextY;
  }, [activeId, embedded, reducedMotion, springY, targetY]);

  useLayoutEffect(() => {
    measureActive();
  }, [measureActive, collapsed, submenuOpen]);

  useEffect(() => {
    const timer = setTimeout(measureActive, 310);
    return () => clearTimeout(timer);
  }, [collapsed, submenuOpen, measureActive]);

  const morphPath = useTransform(springY, (y) => {
    const delta = Math.abs(targetY.get() - y);
    const stretch = reducedMotion ? 0 : Math.min(5, delta * 0.08);
    return buildMorphPath(y, listWidth, collapsed, stretch);
  });

  const handleSelectItem = (item: NavEntry) => {
    if (controlledActiveId === undefined) setInternalActive(item.id);
    onSelect?.(item.id);
    if (item.children) {
      if (collapsed) {
        setCollapsed(false);
        setSubmenu(true);
      } else {
        setSubmenu(!submenuOpen);
      }
    }
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLUListElement>) => {
    const ids = NOBREBET_SIDEBAR_ITEMS.map((i) => i.id);
    const currentIdx = ids.indexOf(activeId);
    if (e.key === "ArrowDown") {
      e.preventDefault();
      const next = NOBREBET_SIDEBAR_ITEMS[(currentIdx + 1) % ids.length]!;
      handleSelectItem(next);
      itemRefs.current[next.id]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      const prev = NOBREBET_SIDEBAR_ITEMS[(currentIdx - 1 + ids.length) % ids.length]!;
      handleSelectItem(prev);
      itemRefs.current[prev.id]?.focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      const first = NOBREBET_SIDEBAR_ITEMS[0]!;
      handleSelectItem(first);
      itemRefs.current[first.id]?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      const last = NOBREBET_SIDEBAR_ITEMS[NOBREBET_SIDEBAR_ITEMS.length - 1]!;
      handleSelectItem(last);
      itemRefs.current[last.id]?.focus();
    }
  };

  const widthPx = collapsed ? COLLAPSED_W : EXPANDED_W;
  const fillUrl =
    variant === "metallic"
      ? `url(#nb-ms-metal-${uid})`
      : variant === "glow"
        ? `url(#nb-ms-glow-fill-${uid})`
        : theme === "light"
          ? "#A16C32"
          : "#B88245";

  return (
    <aside
      aria-label={label}
      data-testid={`morphing-sidebar-${variant}`}
      data-variant={variant}
      data-theme={theme}
      data-collapsed={collapsed ? "true" : "false"}
      data-reduced-motion={reducedMotion ? "true" : "false"}
      data-embedded={embedded ? "true" : "false"}
      className="nb-ms-root"
      style={{ width: `${widthPx}px` }}
    >
      <div className="nb-ms-header">
        <div className="nb-ms-brand">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src="/brand/nobrebet/logo-symbol.webp"
            alt="NobreBet"
            width={32}
            height={32}
            className="nb-ms-logo-symbol"
          />
          <span className="nb-ms-wordmark">
            Nobre<span className="nb-ms-wordmark-bet">Bet</span>
          </span>
        </div>

        <button
          type="button"
          onClick={() => setCollapsed(!collapsed)}
          aria-label={collapsed ? "Expandir menu lateral" : "Recolher menu lateral"}
          aria-expanded={!collapsed}
          data-testid={`morphing-collapse-${variant}`}
          className="nb-ms-collapse-btn"
        >
          {collapsed ? <ChevronRight className="h-4 w-4" aria-hidden="true" /> : <ChevronLeft className="h-4 w-4" aria-hidden="true" />}
        </button>
      </div>

      <nav className="nb-ms-nav-scroll" aria-label={`Itens ${variant}`}>
        <ul ref={listRef} className="nb-ms-list" onKeyDown={handleKeyDown}>
          {/* Único indicador SVG conectado à lateral direita */}
          <li aria-hidden="true" className="nb-ms-indicator-layer">
            <svg width="100%" height="100%" className="overflow-visible">
              <defs>
                <linearGradient id={`nb-ms-metal-${uid}`} x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#E4B779" />
                  <stop offset="52%" stopColor="#B88245" />
                  <stop offset="100%" stopColor="#7A4A1E" />
                </linearGradient>
                <linearGradient id={`nb-ms-glow-fill-${uid}`} x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor={theme === "light" ? "rgba(184,130,69,0.22)" : "rgba(184,130,69,0.34)"} />
                  <stop offset="100%" stopColor={theme === "light" ? "rgba(228,183,121,0.12)" : "rgba(228,183,121,0.16)"} />
                </linearGradient>
                <filter id={`nb-ms-soft-glow-${uid}`} x="-15%" y="-30%" width="130%" height="160%">
                  <feDropShadow dx="0" dy="0" stdDeviation="6" floodColor="#E4B779" floodOpacity="0.42" />
                </filter>
              </defs>
              <motion.path
                data-testid={`morphing-indicator-${variant}`}
                d={morphPath}
                fill={fillUrl}
                stroke={variant === "glow" ? "#E4B779" : variant === "metallic" ? "rgba(245,216,168,0.55)" : "none"}
                strokeWidth={variant === "glow" ? 1.5 : variant === "metallic" ? 1 : 0}
                filter={variant === "glow" && !reducedMotion ? `url(#nb-ms-soft-glow-${uid})` : undefined}
              />
            </svg>
          </li>

          {NOBREBET_SIDEBAR_ITEMS.map((item) => {
            const isActive = activeId === item.id;
            const Icon = item.Icon;
            return (
              <li key={item.id}>
                <button
                  ref={(el) => {
                    itemRefs.current[item.id] = el;
                  }}
                  type="button"
                  data-testid={`morphing-item-${variant}-${item.id}`}
                  data-active={isActive ? "true" : "false"}
                  aria-current={isActive ? "page" : undefined}
                  aria-expanded={item.children ? submenuOpen : undefined}
                  onClick={() => handleSelectItem(item)}
                  className="nb-ms-item-btn"
                >
                  <Icon aria-hidden="true" className="nb-ms-icon h-[18px] w-[18px]" />
                  <span className="nb-ms-label">{item.label}</span>
                  {item.children && (
                    <ChevronDown
                      aria-hidden="true"
                      className={`nb-ms-chevron h-3.5 w-3.5 shrink-0 transition-transform duration-[240ms] ${
                        submenuOpen ? "rotate-180" : ""
                      }`}
                    />
                  )}
                  <span role="tooltip" className="nb-ms-tooltip">
                    {item.label}
                  </span>
                </button>

                {item.children && !collapsed && (
                  <AnimatePresence initial={false}>
                    {submenuOpen && (
                      <motion.div
                        key="submenu"
                        initial={reducedMotion ? false : { height: 0, opacity: 0 }}
                        animate={{ height: "auto", opacity: 1 }}
                        exit={reducedMotion ? undefined : { height: 0, opacity: 0 }}
                        transition={reducedMotion ? { duration: 0.01 } : { duration: 0.24, ease: MOTION_EASING.standard }}
                        className="nb-ms-submenu"
                        onAnimationComplete={measureActive}
                      >
                        <div className="mt-1 flex flex-col gap-0.5 pb-1">
                          {item.children.map((sub) => (
                            <button
                              key={sub.id}
                              type="button"
                              data-active={activeSubId === sub.id ? "true" : "false"}
                              onClick={() => {
                                setActiveSubId(sub.id);
                                onSelectSubcategory?.(sub.href);
                              }}
                              className="nb-ms-sub-btn"
                            >
                              <span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-current opacity-65" />
                              <span>{sub.label}</span>
                            </button>
                          ))}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                )}
              </li>
            );
          })}
        </ul>
      </nav>

      <div className="nb-ms-footer">
        <span className="nb-ms-avatar" aria-hidden="true">
          NB
        </span>
        <div className="nb-ms-profile-meta">
          <p className="truncate text-xs font-bold">Jogador Demo</p>
          <p className="truncate text-[11px] opacity-70">FCRED · Homologação</p>
        </div>
      </div>
    </aside>
  );
}
