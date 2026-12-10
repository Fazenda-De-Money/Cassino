// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { PLAYER_PREFS_STORAGE_KEY, useUiStore } from "@/stores/ui-store";

const store = () => useUiStore.getState();

beforeEach(() => {
  window.localStorage.clear();
  useUiStore.setState({ prefsOwner: "anon", favoriteIds: [], recentGameIds: [], readNotificationIds: [], dismissedNotificationIds: [], avatarStyle: "initials" });
});

describe("preferências privadas isoladas por identidade", () => {
  it("favoritos/recentes/avatar de A não aparecem para B e voltam para A", () => {
    store().setPreferencesOwner("usr_a");
    store().toggleFavorite("mines");
    store().recordRecentGame("dice");
    store().setAvatarStyle("emerald" as never);
    store().setPreferencesOwner("usr_b");
    expect(store().favoriteIds).toEqual([]);
    expect(store().recentGameIds).toEqual([]);
    expect(store().avatarStyle).toBe("initials");
    store().toggleFavorite("wheel");
    store().setPreferencesOwner("usr_a");
    expect(store().favoriteIds).toEqual(["mines"]);
    expect(store().recentGameIds).toEqual(["dice"]);
    store().setPreferencesOwner(null);
    expect(store().favoriteIds).toEqual([]);
  });

  it("preferências de dispositivo (idioma) permanecem compartilhadas", () => {
    store().setPreferencesOwner("usr_a");
    store().setPreferredLocale("en-US");
    store().setPreferencesOwner("usr_b");
    store().hydratePreferencesFromStorage();
    expect(store().preferredLocale).toBe("en-US");
  });

  it("listas legadas sem dono migram só para o visitante, nunca para uma conta", () => {
    window.localStorage.setItem(PLAYER_PREFS_STORAGE_KEY, JSON.stringify({ favoriteIds: ["legado"] }));
    store().hydratePreferencesFromStorage();
    expect(store().favoriteIds).toEqual(["legado"]);
    store().setPreferencesOwner("usr_a");
    expect(store().favoriteIds).toEqual([]);
  });
});
