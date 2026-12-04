"use client";

import { create } from "zustand";
import type { AvatarStyle } from "@/components/ui/Avatar";
import { THEME_STORAGE_KEY, normalizeTheme, type PlayerTheme } from "@/lib/theme";

export type PreferredLocale = "pt-BR" | "en-US";

export interface ToastMessage {
  id: string;
  kind: "info" | "success" | "warning" | "error";
  title: string;
  detail?: string;
}

interface UiState {
  theme: PlayerTheme;
  mobileNavOpen: boolean;
  prefersReducedMotionOverride: boolean;
  avatarStyle: AvatarStyle;
  soundEnabled: boolean;
  preferredLocale: PreferredLocale;
  toasts: ToastMessage[];
  setTheme: (theme: PlayerTheme) => void;
  toggleTheme: () => void;
  hydrateThemeFromStorage: () => void;
  setMobileNavOpen: (open: boolean) => void;
  setReducedMotionOverride: (enabled: boolean) => void;
  setAvatarStyle: (style: AvatarStyle) => void;
  setSoundEnabled: (enabled: boolean) => void;
  setPreferredLocale: (locale: PreferredLocale) => void;
  pushToast: (toast: Omit<ToastMessage, "id">) => string;
  dismissToast: (id: string) => void;
}

const toastTimers = new Map<string, ReturnType<typeof setTimeout>>();
let toastSeq = 0;

export function clearAllToastTimers(): void {
  for (const timer of toastTimers.values()) {
    clearTimeout(timer);
  }
  toastTimers.clear();
}

export const useUiStore = create<UiState>((set, get) => ({
  theme: "dark",
  mobileNavOpen: false,
  prefersReducedMotionOverride: false,
  avatarStyle: "initials",
  soundEnabled: false,
  preferredLocale: "pt-BR",
  toasts: [],
  setTheme: (theme) => {
    if (typeof document !== "undefined") {
      document.documentElement.dataset.theme = theme;
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, theme);
      } catch {
        // Storage can be restricted in sandboxed contexts; theme still updates in DOM.
      }
    }
    set({ theme });
  },
  toggleTheme: () => {
    const next: PlayerTheme = get().theme === "dark" ? "light" : "dark";
    get().setTheme(next);
  },
  hydrateThemeFromStorage: () => {
    if (typeof window === "undefined") return;
    try {
      const saved = normalizeTheme(window.localStorage.getItem(THEME_STORAGE_KEY));
      document.documentElement.dataset.theme = saved;
      set({ theme: saved });
    } catch {
      document.documentElement.dataset.theme = "dark";
    }
  },
  setMobileNavOpen: (mobileNavOpen) => set({ mobileNavOpen }),
  setReducedMotionOverride: (prefersReducedMotionOverride) => set({ prefersReducedMotionOverride }),
  setAvatarStyle: (avatarStyle) => set({ avatarStyle }),
  setSoundEnabled: (soundEnabled) => set({ soundEnabled }),
  setPreferredLocale: (preferredLocale) => set({ preferredLocale }),
  pushToast: (toast) => {
    toastSeq += 1;
    const id = `toast-${toastSeq}-${Date.now()}`;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { ...toast, id }] }));
    const timer = setTimeout(() => {
      toastTimers.delete(id);
      set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
    }, 5000);
    toastTimers.set(id, timer);
    return id;
  },
  dismissToast: (id) => {
    const timer = toastTimers.get(id);
    if (timer) {
      clearTimeout(timer);
      toastTimers.delete(id);
    }
    set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) }));
  },
}));
