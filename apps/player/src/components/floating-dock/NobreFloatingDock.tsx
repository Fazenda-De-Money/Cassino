"use client";

import {
  Bell,
  Clock,
  Headphones,
  Heart,
  Home,
  LayoutGrid,
  Lock,
  LogOut,
  MoreHorizontal,
  Search,
  Settings,
  ShieldCheck,
  User,
  X,
} from "lucide-react";
import { AnimatePresence, motion, useMotionValue, useSpring, useTransform, type MotionValue } from "motion/react";
import { useEffect, useId, useRef, useState } from "react";
import {
  DOCK_MOTION,
  NOBRE_DOCK_PRIMARY_ITEMS,
  NOBRE_DOCK_SECONDARY_ITEMS,
  type DockNavItem,
  type DockTheme,
  type DockVariant,
} from "./dock-motion-config";
import "./nobre-floating-dock.css";

export interface NobreFloatingDockProps {
  variant: DockVariant;
  theme?: DockTheme;
  activeId: string;
  onSelect: (id: string, href: string) => void;
  reducedMotion?: boolean;
  showMoreButton?: boolean;
  showTooltips?: boolean;
  ariaLabel?: string;
}

const ICON_MAP = {
  home: Home,
  catalog: LayoutGrid,
  search: Search,
  support: Headphones,
  account: User,
  more: MoreHorizontal,
} as const;

const SECONDARY_ICON_MAP: Record<string, typeof Heart> = {
  favorites: Heart,
  recent: Clock,
  notifications: Bell,
  preferences: Settings,
  security: ShieldCheck,
  privacy: Lock,
  "support-center": Headphones,
  logout: LogOut,
};

function DockItemButton({
  item,
  active,
  variant,
  instanceId,
  mouseX,
  enableMagnification,
  enableTooltips,
  reducedMotion,
  onPress,
}: {
  item: DockNavItem;
  active: boolean;
  variant: DockVariant;
  instanceId: string;
  mouseX: MotionValue<number>;
  enableMagnification: boolean;
  enableTooltips: boolean;
  reducedMotion: boolean;
  onPress: () => void;
}) {
  const ref = useRef<HTMLButtonElement | null>(null);
  const [hovered, setHovered] = useState(false);
  const [touchPulse, setTouchPulse] = useState(false);
  const Icon = ICON_MAP[item.iconName];

  const distance = useTransform(mouseX, (val) => {
    const bounds = ref.current?.getBoundingClientRect();
    if (!bounds || !Number.isFinite(val)) return 999;
    return val - bounds.left - bounds.width / 2;
  });

  const maxRatio = DOCK_MOTION.magnification.maxIconPx / DOCK_MOTION.magnification.baseIconPx;
  const rawScale = useTransform(
    distance,
    [-DOCK_MOTION.magnification.distancePx, 0, DOCK_MOTION.magnification.distancePx],
    [1, enableMagnification && !reducedMotion ? maxRatio : 1, 1],
  );
  const springScale = useSpring(rawScale, DOCK_MOTION.magnification.spring);

  const handleClick = () => {
    if (!reducedMotion) {
      setTouchPulse(true);
      setTimeout(() => setTouchPulse(false), 220);
    }
    onPress();
  };

  return (
    <motion.button
      ref={ref}
      type="button"
      data-testid={`dock-item-${variant}-${item.id}`}
      data-active={active ? "true" : "false"}
      aria-label={item.label}
      aria-current={active ? "page" : undefined}
      onClick={handleClick}
      onPointerEnter={(e) => {
        if (e.pointerType === "mouse") setHovered(true);
      }}
      onPointerLeave={() => setHovered(false)}
      onFocus={() => setHovered(true)}
      onBlur={() => setHovered(false)}
      whileTap={reducedMotion ? undefined : { scale: DOCK_MOTION.touch.pressScale }}
      transition={{ duration: 0.1 }}
      className="nb-dock-item"
    >
      {active && (
        <motion.span
          layoutId={`nb-dock-active-${instanceId}`}
          data-testid={`dock-active-indicator-${variant}`}
          transition={reducedMotion ? DOCK_MOTION.reducedTransition : DOCK_MOTION.indicatorSpring}
          className="nb-dock-active-pill"
        >
          <span className="nb-dock-active-bar" aria-hidden="true" />
        </motion.span>
      )}

      <AnimatePresence>
        {enableTooltips && hovered && (
          <span className="nb-dock-tooltip-anchor hidden sm:flex">
            <motion.span
              role="tooltip"
              initial={reducedMotion ? false : { opacity: 0, y: 6, scale: 0.94 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={reducedMotion ? undefined : { opacity: 0, y: 4, scale: 0.94 }}
              transition={{ duration: reducedMotion ? 0.01 : 0.15 }}
              className="nb-dock-tooltip"
            >
              {item.label}
            </motion.span>
          </span>
        )}
      </AnimatePresence>

      <motion.span
        className="nb-dock-icon-slot"
        style={{ scale: enableMagnification && !reducedMotion ? springScale : 1 }}
        animate={
          reducedMotion
            ? undefined
            : touchPulse
              ? { scale: DOCK_MOTION.touch.temporaryMagnification }
              : active
                ? { scale: DOCK_MOTION.touch.activeScale }
                : undefined
        }
        transition={{ duration: 0.16 }}
      >
        <Icon
          aria-hidden="true"
          className="h-[22px] w-[22px]"
          style={{
            color: active ? "var(--nb-dock-bronze-light)" : undefined,
            filter:
              active && !reducedMotion && variant !== "magic-bronze"
                ? "drop-shadow(0 0 6px rgba(228,183,121,0.55))"
                : undefined,
          }}
        />
      </motion.span>

      <span className="nb-dock-label">{item.label}</span>
    </motion.button>
  );
}

export function NobreFloatingDock({
  variant,
  theme = "dark",
  activeId,
  onSelect,
  reducedMotion = false,
  showMoreButton = variant !== "magic-bronze",
  showTooltips = true,
  ariaLabel = "Navegação principal Nobre Floating Dock",
}: NobreFloatingDockProps) {
  const instanceId = useId().replace(/:/g, "");
  const mouseX = useMotionValue(Infinity);
  const [menuOpen, setMenuOpen] = useState(false);
  const moreBtnRef = useRef<HTMLDivElement | null>(null);
  const closeMenuBtnRef = useRef<HTMLButtonElement | null>(null);

  const enableMagnification = variant === "magic-bronze" || variant === "nobre-hybrid";

  useEffect(() => {
    if (!menuOpen) return;
    closeMenuBtnRef.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMenuOpen(false);
        const btn = moreBtnRef.current?.querySelector("button");
        btn?.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [menuOpen]);

  const items: readonly DockNavItem[] = showMoreButton
    ? [...NOBRE_DOCK_PRIMARY_ITEMS, { id: "more", label: "Mais", href: "#more", iconName: "more" }]
    : NOBRE_DOCK_PRIMARY_ITEMS;

  return (
    <div
      className="nb-dock-wrap"
      data-testid={`nobre-dock-${variant}`}
      data-variant={variant}
      data-theme={theme}
      data-reduced-motion={reducedMotion ? "true" : "false"}
    >
      {/* Painel complementar expansível ("Mais") */}
      <AnimatePresence>
        {menuOpen && (
          <motion.div
            role="dialog"
            aria-modal="false"
            aria-label="Menu complementar NobreBet"
            data-testid={`dock-expandable-menu-${variant}`}
            initial={reducedMotion ? false : { opacity: 0, y: 14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reducedMotion ? undefined : { opacity: 0, y: 10, scale: 0.96 }}
            transition={reducedMotion ? DOCK_MOTION.reducedTransition : DOCK_MOTION.panelSpring}
            className="nb-dock-menu-panel"
          >
            <div className="mb-2 flex items-center justify-between px-1">
              <span className="text-xs font-extrabold uppercase tracking-wider" style={{ color: "var(--nb-dock-bronze-light)" }}>
                Mais opções
              </span>
              <button
                ref={closeMenuBtnRef}
                type="button"
                aria-label="Fechar menu complementar"
                onClick={() => setMenuOpen(false)}
                className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[var(--nb-dock-border)]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-1">
              {NOBRE_DOCK_SECONDARY_ITEMS.map((sec, idx) => {
                const SecIcon = SECONDARY_ICON_MAP[sec.id] ?? Heart;
                return (
                  <motion.button
                    key={sec.id}
                    type="button"
                    data-testid={`dock-more-${variant}-${sec.id}`}
                    initial={reducedMotion ? false : { opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={reducedMotion ? DOCK_MOTION.reducedTransition : { delay: idx * 0.025, duration: 0.16 }}
                    onClick={() => {
                      onSelect(sec.id, sec.href);
                      setMenuOpen(false);
                    }}
                    className="nb-dock-menu-btn"
                    style={sec.danger ? { color: theme === "light" ? "#b91c1c" : "#fda4af" } : undefined}
                  >
                    <span className="inline-flex items-center gap-2 truncate">
                      <SecIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">{sec.label}</span>
                    </span>
                  </motion.button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Cápsula flutuante principal */}
      <nav
        aria-label={ariaLabel}
        onPointerMove={(e) => {
          if (e.pointerType === "mouse" && enableMagnification && !reducedMotion) {
            mouseX.set(e.clientX);
          }
        }}
        onPointerLeave={() => mouseX.set(Infinity)}
        className="nb-dock-capsule"
        style={{ gridTemplateColumns: `repeat(${items.length}, minmax(0, 1fr))` }}
      >
        {items.map((item) => {
          const isMore = item.id === "more";
          const isActive = isMore ? menuOpen : activeId === item.id;
          const node = (
            <DockItemButton
              key={item.id}
              item={item}
              active={isActive}
              variant={variant}
              instanceId={instanceId}
              mouseX={mouseX}
              enableMagnification={enableMagnification}
              enableTooltips={showTooltips}
              reducedMotion={reducedMotion}
              onPress={() => {
                if (isMore) {
                  setMenuOpen((v) => !v);
                } else {
                  setMenuOpen(false);
                  onSelect(item.id, item.href);
                }
              }}
            />
          );
          return isMore ? (
            <div key={item.id} ref={moreBtnRef} className="contents">
              {node}
            </div>
          ) : (
            node
          );
        })}
      </nav>
    </div>
  );
}
