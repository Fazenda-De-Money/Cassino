"use client";

import { useId, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";

export interface TabItem {
  id: string;
  label: string;
  badge?: string;
  disabled?: boolean;
  content: ReactNode;
}

export interface TabsProps {
  items: readonly TabItem[];
  activeId?: string;
  defaultActiveId?: string;
  onChange?: (id: string) => void;
  ariaLabel?: string;
  className?: string;
}

/** Abas WAI-ARIA Esmeralda com navegação por setas, Home/End e alvos >= 44px. */
export function Tabs({
  items,
  activeId,
  defaultActiveId,
  onChange,
  ariaLabel = "Abas",
  className,
}: TabsProps) {
  const baseId = useId();
  const [internalActive, setInternalActive] = useState(
    () => defaultActiveId ?? items.find((i) => !i.disabled)?.id ?? items[0]?.id ?? "",
  );
  const currentId = activeId ?? internalActive;
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  function selectTab(nextId: string) {
    if (!activeId) setInternalActive(nextId);
    onChange?.(nextId);
  }

  function handleKeyDown(index: number, event: React.KeyboardEvent<HTMLButtonElement>) {
    const enabledIndices = items
      .map((item, idx) => (!item.disabled ? idx : -1))
      .filter((idx) => idx >= 0);
    if (enabledIndices.length === 0) return;

    const pos = enabledIndices.indexOf(index);
    let targetIndex = -1;
    if (event.key === "ArrowRight") {
      targetIndex = enabledIndices[(pos + 1) % enabledIndices.length];
    } else if (event.key === "ArrowLeft") {
      targetIndex = enabledIndices[(pos - 1 + enabledIndices.length) % enabledIndices.length];
    } else if (event.key === "Home") {
      targetIndex = enabledIndices[0];
    } else if (event.key === "End") {
      targetIndex = enabledIndices[enabledIndices.length - 1];
    }

    if (targetIndex >= 0) {
      event.preventDefault();
      const targetItem = items[targetIndex];
      if (targetItem) {
        selectTab(targetItem.id);
        tabRefs.current[targetIndex]?.focus();
      }
    }
  }

  const activeItem = items.find((i) => i.id === currentId) ?? items[0];

  return (
    <div className={cn("space-y-4", className)}>
      <div
        role="tablist"
        aria-label={ariaLabel}
        className="flex flex-wrap gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-1.5"
      >
        {items.map((item, idx) => {
          const selected = activeItem?.id === item.id;
          const tabId = `${baseId}-tab-${item.id}`;
          const panelId = `${baseId}-panel-${item.id}`;
          return (
            <button
              key={item.id}
              ref={(el) => {
                tabRefs.current[idx] = el;
              }}
              id={tabId}
              type="button"
              role="tab"
              aria-selected={selected}
              aria-controls={panelId}
              disabled={item.disabled}
              tabIndex={selected ? 0 : -1}
              onClick={() => !item.disabled && selectTab(item.id)}
              onKeyDown={(e) => handleKeyDown(idx, e)}
              className={cn(
                "inline-flex min-h-11 items-center gap-2 rounded-md px-4 text-sm font-semibold transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-45",
                selected
                  ? "bg-[var(--primary)] text-[var(--primary-foreground)] shadow-[var(--elev-1)]"
                  : "text-[var(--muted-foreground)] hover:bg-[var(--popover)] hover:text-[var(--foreground)]",
              )}
            >
              <span>{item.label}</span>
              {item.badge ? (
                <span
                  className={cn(
                    "rounded-full px-2 py-0.5 text-[11px] font-bold",
                    selected
                      ? "bg-black/20 text-[var(--primary-foreground)]"
                      : "bg-[var(--muted)] text-[var(--foreground)]",
                  )}
                >
                  {item.badge}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>

      {activeItem ? (
        <div
          id={`${baseId}-panel-${activeItem.id}`}
          role="tabpanel"
          aria-labelledby={`${baseId}-tab-${activeItem.id}`}
          tabIndex={0}
          className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-5 shadow-[var(--elev-1)]"
        >
          {activeItem.content}
        </div>
      ) : null}
    </div>
  );
}
