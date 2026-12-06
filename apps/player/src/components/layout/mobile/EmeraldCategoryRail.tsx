"use client";

import { Coins, Compass, Dices, Disc, GitBranch, LayoutGrid, TrendingUp } from "lucide-react";
import { cn } from "@/lib/cn";
import {
  EMERALD_CATEGORY_ITEMS,
  type EmeraldCategoryKey,
} from "./emerald-mobile-data";

export interface EmeraldCategoryRailProps {
  activeCategory: EmeraldCategoryKey;
  onSelectCategory: (cat: EmeraldCategoryKey) => void;
}

const ICONS: Record<EmeraldCategoryKey, typeof Compass> = {
  all: Compass,
  roulette: Disc,
  slots: LayoutGrid,
  dice: Dices,
  coinflip: Coins,
  plinko: GitBranch,
  limbo: TrendingUp,
};

/**
 * Faixa horizontal rolável de categorias abaixo de 1024px (`lg:hidden`).
 * Alvos touch >= 44px, scroll-snap suave e zero setas sobrepostas.
 */
export function EmeraldCategoryRail({
  activeCategory,
  onSelectCategory,
}: EmeraldCategoryRailProps) {
  return (
    <nav
      aria-label="Categorias de simulação"
      className="cz-mobile-surface cz-mobile-only border-b border-[var(--border)] bg-[var(--surface)] lg:hidden"
    >
      <div className="cz-cat-rail cz-px-safe flex items-center gap-2 py-2">
        {EMERALD_CATEGORY_ITEMS.map((item) => {
          const Icon = ICONS[item.key];
          const active = activeCategory === item.key;
          return (
            <button
              key={item.key}
              type="button"
              aria-pressed={active}
              onClick={() => onSelectCategory(item.key)}
              className={cn(
                "cz-touch-control cz-motion-interactive inline-flex min-h-11 shrink-0 snap-start items-center gap-2 rounded-lg border px-3.5 text-[13px] font-bold",
                active
                  ? "border-[var(--primary)] bg-[var(--primary)] text-[var(--primary-foreground)]"
                  : "border-[var(--border)] bg-[var(--card)] text-[var(--muted-foreground)] hover:bg-[var(--popover)] hover:text-[var(--foreground)]",
              )}
            >
              <Icon aria-hidden="true" className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
