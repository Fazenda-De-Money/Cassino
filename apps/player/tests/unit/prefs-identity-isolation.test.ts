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

  it("tema é da conta: sair de A volta ao padrão e B (sem preferências no PAM) não herda o tema de A", () => {
    store().setPreferencesOwner("usr_a");
    store().setTheme("light");
    store().setPreferencesOwner(null); // logout
    expect(store().theme).toBe("dark");
    expect(document.documentElement.dataset.theme).toBe("dark");
    store().setPreferencesOwner("usr_b");
    expect(store().theme).toBe("dark");
    store().setPreferencesOwner(null);
    store().setTheme("light"); // visitante escolhe no dispositivo
    store().setPreferencesOwner("usr_c"); // entrar mantém a escolha anônima (vinculada ao entrar)
    expect(store().theme).toBe("light");
  });

  it("após recarregar a página (store novo), tema salvo por outra conta não é aplicado ao visitante nem à conta seguinte", () => {
    store().setPreferencesOwner("usr_a");
    store().setTheme("light");
    useUiStore.setState({ prefsOwner: "anon", theme: "light" }); // recarga: memória zerada, localStorage mantido
    store().setPreferencesOwner(null);
    expect(store().theme).toBe("dark");
    expect(window.localStorage.getItem("eb_player_theme_owner")).toBe("anon");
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
