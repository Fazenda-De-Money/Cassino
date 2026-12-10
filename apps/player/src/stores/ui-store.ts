"use client";

import { create } from "zustand";
import type { AvatarStyle } from "@/components/ui/Avatar";
import { THEME_STORAGE_KEY, normalizeTheme, type PlayerTheme } from "@/lib/theme";

export type PreferredLocale = "pt-BR" | "en-US";
export type GraphicsQuality = "high" | "eco";

export const PLAYER_PREFS_STORAGE_KEY = "eb_player_prefs_v1";

/** Preferências privadas: isoladas por identidade (nunca compartilhadas entre contas no mesmo navegador). */
interface PrivatePreferences {
  avatarStyle?: AvatarStyle;
  favoriteIds?: string[];
  recentGameIds?: string[];
  readNotificationIds?: string[];
  dismissedNotificationIds?: string[];
}

export const ANON_PREFS_OWNER = "anon";
// shortcut: guarda até 8 identidades por navegador; trocar por persistência no PAM quando houver endpoint.
const MAX_PREF_OWNERS = 8;

interface PersistedPreferences extends PrivatePreferences {
  /** Buckets por actor.id; os campos privados no topo são legado e migram para o bucket anônimo. */
  owners?: Record<string, PrivatePreferences>;
  soundEnabled?: boolean;
  musicEnabled?: boolean;
  sfxEnabled?: boolean;
  masterVolume?: number;
  graphicsQuality?: GraphicsQuality;
  prefersReducedMotionOverride?: boolean;
  preferredLocale?: PreferredLocale;
  favoriteIds?: string[];
  recentGameIds?: string[];
  readNotificationIds?: string[];
  dismissedNotificationIds?: string[];
}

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
  musicEnabled: boolean;
  sfxEnabled: boolean;
  masterVolume: number;
  graphicsQuality: GraphicsQuality;
  preferredLocale: PreferredLocale;
  favoriteIds: string[];
  recentGameIds: string[];
  readNotificationIds: string[];
  dismissedNotificationIds: string[];
  prefsOwner: string;
  toasts: ToastMessage[];
  setTheme: (theme: PlayerTheme) => void;
  toggleTheme: () => void;
  hydrateThemeFromStorage: () => void;
  hydratePreferencesFromStorage: () => void;
  setPreferencesOwner: (ownerId: string | null) => void;
  applyServerPreferences: (ownerId: string, prefs: {
    theme?: PlayerTheme;
    locale?: PreferredLocale;
    avatarStyle?: AvatarStyle;
    soundEnabled?: boolean;
    musicEnabled?: boolean;
    sfxEnabled?: boolean;
    masterVolume?: number;
    graphicsQuality?: GraphicsQuality;
    reducedMotion?: boolean;
    favoriteIds?: string[];
    recentGameIds?: string[];
    updatedAt?: string;
  }) => void;
  setMobileNavOpen: (open: boolean) => void;
  setReducedMotionOverride: (enabled: boolean) => void;
  setAvatarStyle: (style: AvatarStyle) => void;
  setSoundEnabled: (enabled: boolean) => void;
  setMusicEnabled: (enabled: boolean) => void;
  setSfxEnabled: (enabled: boolean) => void;
  setMasterVolume: (vol: number) => void;
  setGraphicsQuality: (q: GraphicsQuality) => void;
  setPreferredLocale: (locale: PreferredLocale) => void;
  toggleFavorite: (gameId: string) => void;
  recordRecentGame: (gameId: string) => void;
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: (ids: readonly string[]) => void;
  clearReadNotifications: (ids: readonly string[]) => void;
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

function readPersisted(): PersistedPreferences | null {
  try {
    const raw = window.localStorage.getItem(PLAYER_PREFS_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as PersistedPreferences) : null;
  } catch {
    return null;
  }
}

function privateFor(parsed: PersistedPreferences | null, owner: string) {
  const legacy = owner === ANON_PREFS_OWNER && !parsed?.owners ? parsed : null;
  const src: PrivatePreferences = parsed?.owners?.[owner] ?? legacy ?? {};
  const list = (v: unknown, max: number) => (Array.isArray(v) ? (v as string[]).slice(0, max) : []);
  return {
    avatarStyle: src.avatarStyle ?? ("initials" as AvatarStyle),
    favoriteIds: list(src.favoriteIds, 24),
    recentGameIds: list(src.recentGameIds, 12),
    readNotificationIds: list(src.readNotificationIds, 40),
    dismissedNotificationIds: list(src.dismissedNotificationIds, 40),
  };
}

function savePersistedPrefs(state: UiState): void {
  if (typeof window === "undefined") return;
  try {
    const owners = { ...readPersisted()?.owners };
    delete owners[state.prefsOwner];
    owners[state.prefsOwner] = {
      avatarStyle: state.avatarStyle,
      favoriteIds: state.favoriteIds,
      recentGameIds: state.recentGameIds,
      readNotificationIds: state.readNotificationIds,
      dismissedNotificationIds: state.dismissedNotificationIds,
    };
    const keys = Object.keys(owners);
    for (const k of keys.slice(0, Math.max(0, keys.length - MAX_PREF_OWNERS))) delete owners[k];
    const payload: PersistedPreferences = {
      soundEnabled: state.soundEnabled,
      musicEnabled: state.musicEnabled,
      sfxEnabled: state.sfxEnabled,
      masterVolume: state.masterVolume,
      graphicsQuality: state.graphicsQuality,
      prefersReducedMotionOverride: state.prefersReducedMotionOverride,
      preferredLocale: state.preferredLocale,
      owners,
    };
    window.localStorage.setItem(PLAYER_PREFS_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignora caso localStorage esteja bloqueado em sandbox
  }
}

const THEME_OWNER_KEY = "eb_player_theme_owner";
function themeOwner(): string | null {
  try {
    return typeof window === "undefined" ? null : window.localStorage.getItem(THEME_OWNER_KEY);
  } catch {
    return null;
  }
}

export const useUiStore = create<UiState>((set, get) => ({
  theme: "dark",
  mobileNavOpen: false,
  prefersReducedMotionOverride: false,
  avatarStyle: "initials",
  soundEnabled: true,
  musicEnabled: true,
  sfxEnabled: true,
  masterVolume: 0.55,
  graphicsQuality: "high",
  preferredLocale: "pt-BR",
  favoriteIds: [],
  recentGameIds: [],
  readNotificationIds: [],
  dismissedNotificationIds: [],
  prefsOwner: ANON_PREFS_OWNER,
  toasts: [],
  setTheme: (theme) => {
    if (typeof document !== "undefined") {
      document.documentElement.dataset.theme = theme;
      try {
        window.localStorage.setItem(THEME_STORAGE_KEY, theme);
        window.localStorage.setItem(THEME_OWNER_KEY, get().prefsOwner);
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
  hydratePreferencesFromStorage: () => {
    if (typeof window === "undefined") return;
    try {
      const parsed = readPersisted();
      if (!parsed) return;
      set((s) => {
        const reduced =
          typeof parsed.prefersReducedMotionOverride === "boolean"
            ? parsed.prefersReducedMotionOverride
            : s.prefersReducedMotionOverride;
        if (typeof document !== "undefined") {
          document.documentElement.dataset.reducedMotion = reduced ? "true" : "false";
        }
        return {
          ...privateFor(parsed, s.prefsOwner),
          soundEnabled: typeof parsed.soundEnabled === "boolean" ? parsed.soundEnabled : s.soundEnabled,
          musicEnabled: typeof parsed.musicEnabled === "boolean" ? parsed.musicEnabled : s.musicEnabled,
          sfxEnabled: typeof parsed.sfxEnabled === "boolean" ? parsed.sfxEnabled : s.sfxEnabled,
          masterVolume: typeof parsed.masterVolume === "number" ? Math.max(0, Math.min(1, parsed.masterVolume)) : s.masterVolume,
          graphicsQuality: parsed.graphicsQuality === "eco" ? "eco" : "high",
          prefersReducedMotionOverride: reduced,
          preferredLocale: parsed.preferredLocale === "en-US" ? "en-US" : "pt-BR",
        };
      });
    } catch {
      // Fallback para preferências padrão
    }
  },
  setPreferencesOwner: (ownerId) => {
    const prefsOwner = ownerId ?? ANON_PREFS_OWNER;
    // O tema salvo no navegador pertence a quem o escolheu. Se foi uma conta autenticada diferente da identidade atual
    // (logout, troca de conta, inclusive após recarregar a página), volta ao padrão: a próxima conta, mesmo sem
    // preferências no PAM, não herda o tema da anterior. Escolha feita como visitante é mantida ao entrar.
    // Idioma, áudio, gráficos e movimento são do dispositivo (compartilhados por desenho do PLAYER-SERVICES-01).
    const owner = themeOwner();
    const resetTheme = owner !== null && owner !== ANON_PREFS_OWNER && owner !== prefsOwner;
    if (prefsOwner !== get().prefsOwner) {
      // Troca de identidade: carrega só o bucket da nova conta, sem copiar listas da anterior.
      set({ prefsOwner, ...privateFor(typeof window === "undefined" ? null : readPersisted(), prefsOwner) });
    }
    if (resetTheme) get().setTheme("dark");
  },
  applyServerPreferences: (ownerId, prefs) => {
    if (!ownerId || get().prefsOwner !== ownerId) return;
    if (prefs.updatedAt === "1970-01-01T00:00:00.000Z") return;
    if (typeof document !== "undefined") {
      if (prefs.theme) get().setTheme(prefs.theme);
      if (typeof prefs.reducedMotion === "boolean") {
        document.documentElement.dataset.reducedMotion = prefs.reducedMotion ? "true" : "false";
      }
    }
    set((s) => ({
      theme: prefs.theme ?? s.theme,
      preferredLocale: prefs.locale ?? s.preferredLocale,
      avatarStyle: prefs.avatarStyle ?? s.avatarStyle,
      soundEnabled: typeof prefs.soundEnabled === "boolean" ? prefs.soundEnabled : s.soundEnabled,
      musicEnabled: typeof prefs.musicEnabled === "boolean" ? prefs.musicEnabled : s.musicEnabled,
      sfxEnabled: typeof prefs.sfxEnabled === "boolean" ? prefs.sfxEnabled : s.sfxEnabled,
      masterVolume: typeof prefs.masterVolume === "number" ? prefs.masterVolume : s.masterVolume,
      graphicsQuality: prefs.graphicsQuality ?? s.graphicsQuality,
      prefersReducedMotionOverride:
        typeof prefs.reducedMotion === "boolean" ? prefs.reducedMotion : s.prefersReducedMotionOverride,
      favoriteIds: Array.isArray(prefs.favoriteIds) ? prefs.favoriteIds.slice(0, 24) : s.favoriteIds,
      recentGameIds: Array.isArray(prefs.recentGameIds) ? prefs.recentGameIds.slice(0, 12) : s.recentGameIds,
    }));
    savePersistedPrefs(get());
  },
  setMobileNavOpen: (mobileNavOpen) => set({ mobileNavOpen }),
  setReducedMotionOverride: (prefersReducedMotionOverride) => {
    if (typeof document !== "undefined") {
      document.documentElement.dataset.reducedMotion = prefersReducedMotionOverride ? "true" : "false";
    }
    set({ prefersReducedMotionOverride });
    savePersistedPrefs(get());
  },
  setAvatarStyle: (avatarStyle) => {
    set({ avatarStyle });
    savePersistedPrefs(get());
  },
  setSoundEnabled: (soundEnabled) => {
    set({ soundEnabled });
    savePersistedPrefs(get());
  },
  setMusicEnabled: (musicEnabled) => {
    set({ musicEnabled, soundEnabled: musicEnabled || get().sfxEnabled });
    savePersistedPrefs(get());
  },
  setSfxEnabled: (sfxEnabled) => {
    set({ sfxEnabled, soundEnabled: sfxEnabled || get().musicEnabled });
    savePersistedPrefs(get());
  },
  setMasterVolume: (vol) => {
    set({ masterVolume: Math.max(0, Math.min(1, vol)) });
    savePersistedPrefs(get());
  },
  setGraphicsQuality: (graphicsQuality) => {
    set({ graphicsQuality });
    savePersistedPrefs(get());
  },
  setPreferredLocale: (preferredLocale) => {
    set({ preferredLocale });
    savePersistedPrefs(get());
  },
  toggleFavorite: (gameId) => {
    set((s) => {
      const exists = s.favoriteIds.includes(gameId);
      const favoriteIds = exists ? s.favoriteIds.filter((id) => id !== gameId) : [gameId, ...s.favoriteIds].slice(0, 24);
      return { favoriteIds };
    });
    savePersistedPrefs(get());
  },
  recordRecentGame: (gameId) => {
    set((s) => ({ recentGameIds: [gameId, ...s.recentGameIds.filter((id) => id !== gameId)].slice(0, 12) }));
    savePersistedPrefs(get());
  },
  markNotificationRead: (id) => {
    set((s) => ({ readNotificationIds: s.readNotificationIds.includes(id) ? s.readNotificationIds : [id, ...s.readNotificationIds].slice(0, 40) }));
    savePersistedPrefs(get());
  },
  markAllNotificationsRead: (ids) => {
    set((s) => ({ readNotificationIds: Array.from(new Set([...s.readNotificationIds, ...ids])).slice(0, 40) }));
    savePersistedPrefs(get());
  },
  clearReadNotifications: (ids) => {
    set((s) => ({ dismissedNotificationIds: Array.from(new Set([...s.dismissedNotificationIds, ...ids])).slice(0, 40) }));
    savePersistedPrefs(get());
  },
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
