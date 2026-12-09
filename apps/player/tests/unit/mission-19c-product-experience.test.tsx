// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMERALD_CATALOG_CARDS, EmeraldModelCard } from "@/components/catalog/EmeraldModelCard";
import { MobileBottomNav } from "@/components/layout/mobile/MobileBottomNav";
import { PRODUCT_CATALOG_ITEMS } from "@/config/product-catalog";
import { buildRealNotifications } from "@/lib/account/notifications";
import { useUiStore } from "@/stores/ui-store";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/",
  useSearchParams: () => new URLSearchParams(),
}));

beforeEach(() => {
  useUiStore.setState({
    favoriteIds: [],
    recentGameIds: [],
    readNotificationIds: [],
    dismissedNotificationIds: [],
  });
});

afterEach(() => {
  cleanup();
});

describe("Mission 19C — Esmeralda Bet Product Experience", () => {
  it("exibe MobileBottomNav nas telas principais e oculta durante imersão em jogos/auth", () => {
    const { unmount } = render(<MobileBottomNav pathname="/catalog" />);
    expect(screen.getByTestId("mobile-bottom-nav")).toBeTruthy();
    expect(screen.getAllByRole("link")).toHaveLength(4);
    unmount();

    for (const hiddenRoute of ["/demos/guardian-lynx", "/simulation/roulette_eu", "/login", "/register"]) {
      const res = render(<MobileBottomNav pathname={hiddenRoute} />);
      expect(screen.queryByTestId("mobile-bottom-nav")).toBeNull();
      res.unmount();
    }
  });

  it("permite favoritar e registrar recente em EmeraldModelCard sem aninhar elementos interativos", () => {
    const card = EMERALD_CATALOG_CARDS[0]!;
    const { container } = render(<EmeraldModelCard item={card} />);
    const favBtn = screen.getByRole("button", { name: new RegExp(`Favoritar ${card.title}`, "i") });
    const link = screen.getByRole("link", { name: new RegExp(card.title, "i") });

    expect(link.contains(favBtn)).toBe(false);
    expect(container.querySelector("a button")).toBeNull();

    fireEvent.click(favBtn);
    expect(useUiStore.getState().favoriteIds).toContain(card.id);

    fireEvent.click(link);
    expect(useUiStore.getState().recentGameIds[0]).toBe(card.id);
    expect(PRODUCT_CATALOG_ITEMS.some((i) => i.id === "guardian-lynx")).toBe(true);
    expect(PRODUCT_CATALOG_ITEMS.some((i) => i.id === "jade-hare")).toBe(true);
  });

  it("notificações reais não trazem alertas promocionais falsos", () => {
    const items = buildRealNotifications({ authenticated: true, mfaEnabled: false });
    expect(items.some((n) => n.category === "security")).toBe(true);
    expect(JSON.stringify(items)).not.toMatch(/b[ôo]nus exclusiv|fa[çc]a um dep[óo]sito|resgate gr[áa]tis|[úu]ltima chance/i);
  });
});
