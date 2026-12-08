// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EmeraldHeroBanner } from "@/components/home/EmeraldHeroBanner";
import { EmeraldHomeShowcase } from "@/components/home/EmeraldHomeShowcase";
import { AppShell } from "@/components/layout/AppShell";
import { DesktopHeader } from "@/components/layout/DesktopHeader";
import { DesktopNavigation } from "@/components/layout/DesktopNavigation";
import { ResponsiveContainer } from "@/components/layout/ResponsiveContainer";
import { DESKTOP_PRIMARY_NAV_ITEMS } from "@/config/navigation";

afterEach(() => {
  cleanup();
});

describe("CORE_ZERO Esmeralda Clássica — Componentes & Home (04A.2)", () => {
  it("renderiza ResponsiveContainer centralizado até 1280px", () => {
    const { container } = render(
      <ResponsiveContainer as="main" id="main-content">
        <p>Conteúdo</p>
      </ResponsiveContainer>,
    );
    const el = container.querySelector('[data-shell-container="responsive"]');
    expect(el?.tagName).toBe("MAIN");
    expect(el?.className).toContain("max-w-[1280px]");
  });

  it("renderiza DesktopHeader Esmeralda Bet em barra única com links principais, busca, tema e CTA", () => {
    const onToggleTheme = vi.fn();
    const { container } = render(
      <DesktopHeader
        actor={null}
        servicesSummary={null}
        theme="dark"
        pathname="/"
        onToggleTheme={onToggleTheme}
        onLogout={vi.fn(async () => {})}
      />,
    );

    expect(container.querySelector('[data-testid="desktop-header"]')).toBeTruthy();
    expect(screen.getByRole("link", { name: "Início" }).getAttribute("aria-current")).toBe("page");
    expect(screen.getByRole("link", { name: "Jogos" }).getAttribute("href")).toBe("/catalog");
    expect(screen.getByRole("link", { name: "Favoritos" }).getAttribute("href")).toBe(
      "/catalog?filter=favorites",
    );
    expect(screen.getByRole("link", { name: "Minha conta" }).getAttribute("href")).toBe("/account");
    expect(screen.getByRole("search", { name: "Buscar jogos" })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Entrar" }).getAttribute("href")).toBe("/login");
    expect(screen.getByRole("link", { name: "Criar Conta" }).getAttribute("href")).toBe("/register");
    fireEvent.click(screen.getByRole("button", { name: "Alternar para tema claro" }));
    expect(onToggleTheme).toHaveBeenCalledTimes(1);
  });

  it("suporta navegação centrada e teclado em DesktopNavigation", () => {
    render(<DesktopNavigation items={DESKTOP_PRIMARY_NAV_ITEMS} pathname="/catalog" />);
    const gamesLink = screen.getByRole("link", { name: "Jogos" });
    expect(gamesLink.getAttribute("aria-current")).toBe("page");

    const allLinks = screen.getAllByRole("link");
    allLinks[0].focus();
    fireEvent.keyDown(allLinks[0], { key: "ArrowRight" });
    expect(document.activeElement).toBe(allLinks[1]);

    fireEvent.keyDown(allLinks[1], { key: "End" });
    expect(document.activeElement).toBe(allLinks[allLinks.length - 1]);
  });

  it("renderiza EmeraldHeroBanner e EmeraldHomeShowcase 20A.1 com 6 destaques, 15 jogos, o Aviador Esmeralda e filtro", () => {
    const { container } = render(
      <div>
        <EmeraldHeroBanner />
        <EmeraldHomeShowcase />
      </div>,
    );
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Bem-vindo à Esmeralda Bet");
    expect(screen.getByTestId("homologation-badge").textContent).toMatch(/FCRED/i);
    expect(container.querySelectorAll("#destaques [data-model-card], #destaques [data-demo-card]")).toHaveLength(6);
    expect(container.querySelectorAll("#jogos [data-model-card], #jogos [data-demo-card]")).toHaveLength(15);
    expect(container.querySelector('#jogos [data-game-card="aviador-esmeralda"] a')?.getAttribute("href")).toBe(
      "/jogos/aviador-esmeralda",
    );

    fireEvent.change(screen.getByLabelText("Buscar jogos"), { target: { value: "Dado" } });
    expect(container.querySelectorAll("#jogos [data-model-card], #jogos [data-demo-card]")).toHaveLength(1);
    expect(container.querySelector('#jogos [data-model-card="dice"] a')?.getAttribute("href")).toBe(
      "/simulation/dice",
    );

    fireEvent.change(screen.getByLabelText("Buscar jogos"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Mesa / Clássicos" }));
    expect(container.querySelectorAll("#jogos [data-model-card], #jogos [data-demo-card]")).toHaveLength(3);
  });

  it("AppShell preserva ausência de sidebar/aside e expõe slots congelados para Terminal 4", () => {
    const { container } = render(
      <AppShell
        title="Home"
        heroSlot={<EmeraldHeroBanner />}
        showFooter
        pathname="/"
        actor={null}
        servicesSummary={null}
        theme="dark"
        mobileNavOpen={false}
        onSetMobileNavOpen={vi.fn()}
        onToggleTheme={vi.fn()}
        onLogout={vi.fn(async () => {})}
        renderMobileHeader={(p) => <div data-testid="t4-mobile-header" data-drawer={p.drawerId} />}
        renderMobileDrawer={(p) => <div data-testid="t4-mobile-drawer" data-shell={p.appShellElementId} />}
        renderSafeAreaWrapper={(p) => <div data-testid="t4-safe-area">{p.children}</div>}
      >
        <EmeraldHomeShowcase />
      </AppShell>,
    );

    expect(container.querySelectorAll("aside")).toHaveLength(0);
    expect(screen.getByTestId("t4-mobile-header")).toBeTruthy();
    expect(screen.getByTestId("t4-mobile-drawer")).toBeTruthy();
    expect(screen.getByTestId("t4-safe-area")).toBeTruthy();
    expect(container.querySelector('[data-shell-footer="emerald"]')).toBeTruthy();
  });
});
