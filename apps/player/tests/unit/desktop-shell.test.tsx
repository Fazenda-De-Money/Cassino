// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AppShell } from "@/components/layout/AppShell";
import { DesktopHeader } from "@/components/layout/DesktopHeader";
import { DesktopNavigation } from "@/components/layout/DesktopNavigation";
import { InformativeBanner } from "@/components/layout/InformativeBanner";
import { ResponsiveContainer } from "@/components/layout/ResponsiveContainer";
import { DESKTOP_PRIMARY_NAV_ITEMS } from "@/config/navigation";

afterEach(() => {
  cleanup();
});

describe("CORE_ZERO Desktop & Shared AppShell (04A)", () => {
  it("renderiza ResponsiveContainer centralizado com max-w-[1120px]", () => {
    const { container } = render(
      <ResponsiveContainer as="main" id="main-content">
        <p>Conteúdo</p>
      </ResponsiveContainer>,
    );
    const el = container.querySelector('[data-shell-container="responsive"]');
    expect(el?.tagName).toBe("MAIN");
    expect(el?.className).toContain("max-w-[1120px]");
  });

  it("renderiza DesktopHeader 64px com aviso FCRED, portas e alternância de tema", () => {
    const onToggleTheme = vi.fn();
    const onLogout = vi.fn(async () => {});
    const { container } = render(
      <DesktopHeader
        actor={null}
        servicesSummary={{ onlineCount: 5, total: 6 }}
        theme="dark"
        onToggleTheme={onToggleTheme}
        onLogout={onLogout}
      />,
    );

    expect(container.querySelector('[data-shell-header-main="desktop"]')?.className).toContain("h-16");
    expect(screen.getByText(/Créditos fictícios/i)).toBeTruthy();
    expect(screen.getByText("5/6 portas")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Ativar tema claro" }));
    expect(onToggleTheme).toHaveBeenCalledTimes(1);
  });

  it("suporta navegação por teclado (ArrowRight/ArrowLeft/Home/End) e aria-current em DesktopNavigation", () => {
    render(<DesktopNavigation items={DESKTOP_PRIMARY_NAV_ITEMS} pathname="/catalog" />);
    const catalogLink = screen.getByRole("link", { name: /Catálogo/i });
    expect(catalogLink.getAttribute("aria-current")).toBe("page");

    const allLinks = screen.getAllByRole("link");
    allLinks[0].focus();
    fireEvent.keyDown(allLinks[0], { key: "ArrowRight" });
    expect(document.activeElement).toBe(allLinks[1]);

    fireEvent.keyDown(allLinks[1], { key: "End" });
    expect(document.activeElement).toBe(allLinks[allLinks.length - 1]);

    fireEvent.keyDown(allLinks[allLinks.length - 1], { key: "Home" });
    expect(document.activeElement).toBe(allLinks[0]);
  });

  it("renderiza InformativeBanner estático usando h2 e identidade CORE_ZERO sem marcas externas", () => {
    const { container } = render(<InformativeBanner />);
    const heading = container.querySelector("h2");
    expect(heading?.textContent).toContain("Transparência Probabilística");
    expect(container.textContent).not.toMatch(/7bet/i);
    expect(screen.getByRole("link", { name: "Explorar modelos" }).getAttribute("href")).toBe("/catalog");
  });

  it("AppShell não renderiza sidebar/aside fixa nem bottom nav e aceita slots congelados do Terminal 4", () => {
    const onSetMobileNavOpen = vi.fn();
    const { container } = render(
      <AppShell
        title="Página Teste"
        subtitle="Subtítulo"
        showInformativeBanner
        pathname="/"
        actor={null}
        servicesSummary={null}
        theme="dark"
        mobileNavOpen={false}
        onSetMobileNavOpen={onSetMobileNavOpen}
        onToggleTheme={vi.fn()}
        onLogout={vi.fn(async () => {})}
        renderMobileHeader={(p) => <div data-testid="t4-mobile-header" data-drawer={p.drawerId} />}
        renderMobileDrawer={(p) => <div data-testid="t4-mobile-drawer" data-shell={p.appShellElementId} />}
        renderSafeAreaWrapper={(p) => <div data-testid="t4-safe-area">{p.children}</div>}
      >
        <p>Corpo principal</p>
      </AppShell>,
    );

    expect(container.querySelectorAll("aside")).toHaveLength(0);
    expect(screen.getByTestId("t4-mobile-header").getAttribute("data-drawer")).toBe("cz-mobile-nav-drawer");
    expect(screen.getByTestId("t4-mobile-drawer").getAttribute("data-shell")).toBe("cz-app-shell");
    expect(screen.getByTestId("t4-safe-area")).toBeTruthy();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Página Teste");
  });
});
