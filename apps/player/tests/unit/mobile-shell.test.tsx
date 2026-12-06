// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { useRef, useState } from "react";
import { afterEach, describe, expect, it } from "vitest";
import {
  EmeraldCategoryRail,
  EmeraldMobileShowcase,
  MobileDrawer,
  MobileFilterSheet,
  MobileHeader,
  MobileSafeArea,
  type EmeraldCategoryKey,
  type MobileNavGroup,
} from "@/components/layout/mobile";

const GROUPS: MobileNavGroup[] = [
  {
    id: "main",
    heading: "Laboratório",
    items: [
      { id: "catalog", href: "/catalog", label: "Catálogo de Modelos" },
      { id: "studio", href: "/simulation", label: "Simulation Studio" },
    ],
  },
];

function ShellHarness() {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [filterOpen, setFilterOpen] = useState(false);
  const hamburgerRef = useRef<HTMLButtonElement | null>(null);
  const filterBtnRef = useRef<HTMLButtonElement | null>(null);

  return (
    <>
      <div id="harness-bg">
        <MobileHeader
          drawerOpen={drawerOpen}
          drawerId="test-drawer"
          onToggleDrawer={() => setDrawerOpen((v) => !v)}
          hamburgerRef={hamburgerRef}
          actions={
            <button
              ref={filterBtnRef}
              type="button"
              onClick={() => setFilterOpen(true)}
            >
              Filtros
            </button>
          }
        />
        <MobileSafeArea top bottom horizontal fullViewport>
          <p>Conteúdo Protegido SafeArea</p>
        </MobileSafeArea>
      </div>

      <MobileDrawer
        id="test-drawer"
        open={drawerOpen}
        groups={GROUPS}
        currentPath="/catalog"
        inertTargetId="harness-bg"
        returnFocusRef={hamburgerRef}
        onClose={() => setDrawerOpen(false)}
      />

      <MobileFilterSheet
        id="test-sheet"
        open={filterOpen}
        title="Folha Genérica"
        summaryText="0 filtros selecionados"
        inertTargetId="harness-bg"
        returnFocusRef={filterBtnRef}
        onClose={() => setFilterOpen(false)}
        onClear={() => setFilterOpen(false)}
        onApply={() => setFilterOpen(false)}
      >
        <p>Slot genérico</p>
      </MobileFilterSheet>
    </>
  );
}

function ShowcaseHarness() {
  const [cat, setCat] = useState<EmeraldCategoryKey>("all");
  return (
    <EmeraldMobileShowcase
      category={cat}
      onCategoryChange={setCat}
      inertTargetId="showcase-only-inert"
    />
  );
}

function CategoryShowcaseHarness() {
  const [cat, setCat] = useState<EmeraldCategoryKey>("all");
  return (
    <>
      <EmeraldCategoryRail activeCategory={cat} onSelectCategory={setCat} />
      <EmeraldMobileShowcase
        category={cat}
        onCategoryChange={setCat}
      />
    </>
  );
}

afterEach(() => {
  cleanup();
  document.body.className = "";
});

describe("Mobile & Tablet AppShell Components (Mission 04B + 04B.2)", () => {
  it("aplica classes de safe area e 100dvh em MobileSafeArea", () => {
    const { container } = render(
      <MobileSafeArea top bottom horizontal fullViewport>
        <span>Safe Child</span>
      </MobileSafeArea>,
    );
    const el = container.firstElementChild;
    expect(el?.className).toContain("cz-pt-safe");
    expect(el?.className).toContain("cz-pb-safe");
    expect(el?.className).toContain("cz-px-safe");
    expect(el?.className).toContain("cz-min-h-dvh");
  });

  it("abre MobileDrawer via HamburgerButton, trava scroll/inert, fecha com Escape e devolve foco", () => {
    render(<ShellHarness />);
    const ham = screen.getByRole("button", { name: "Abrir menu de navegação" });
    const bg = document.getElementById("harness-bg")!;
    expect(ham.getAttribute("aria-expanded")).toBe("false");

    fireEvent.click(ham);
    expect(screen.getByRole("dialog", { name: /Navegação CORE_ZERO/i })).toBeTruthy();
    expect(bg.getAttribute("aria-hidden")).toBe("true");
    expect(document.body.classList.contains("cz-drawer-locked")).toBe(true);
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Fechar menu de navegação");

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: /Navegação CORE_ZERO/i })).toBeNull();
    expect(bg.getAttribute("aria-hidden")).toBeNull();
    expect(document.activeElement).toBe(ham);
  });

  it("fecha MobileDrawer automaticamente ao redimensionar para >= 1024px", () => {
    render(<ShellHarness />);
    fireEvent.click(screen.getByRole("button", { name: "Abrir menu de navegação" }));
    expect(screen.getByRole("dialog")).toBeTruthy();

    Object.defineProperty(window, "innerWidth", { writable: true, configurable: true, value: 1024 });
    fireEvent(window, new Event("resize"));
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("abre e fecha MobileFilterSheet genérico com Escape e retorno de foco", () => {
    render(<ShellHarness />);
    const trigger = screen.getByRole("button", { name: "Filtros" });
    fireEvent.click(trigger);

    expect(screen.getByRole("dialog", { name: "Folha Genérica" })).toBeTruthy();
    expect(screen.getByText("Slot genérico")).toBeTruthy();

    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog", { name: "Folha Genérica" })).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });

  it("filtra os 6 modelos Esmeralda pelo trilho de categorias e pela busca", () => {
    render(<CategoryShowcaseHarness />);
    expect(screen.getByText("(6 modelos)")).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Dados" }));
    expect(screen.getByText("(1 modelo)")).toBeTruthy();
    expect(document.querySelector('[data-model-card="dice"]')).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Explorar" }));
    expect(screen.getByText("(6 modelos)")).toBeTruthy();

    const search = screen.getByPlaceholderText("Buscar simulação");
    fireEvent.change(search, { target: { value: "Moeda" } });
    expect(screen.getByText("(0 modelos)")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Limpar filtros" }));
    expect(screen.getByText("(6 modelos)")).toBeTruthy();
  });

  it("abre MobileFilterSheet na vitrine Esmeralda e aplica filtro de dinâmica", () => {
    render(<ShowcaseHarness />);
    fireEvent.click(screen.getByRole("button", { name: "Filtros" }));
    expect(screen.getByRole("dialog", { name: "Filtros de Simulação" })).toBeTruthy();

    fireEvent.click(screen.getByRole("button", { name: "Interação Direta" }));
    expect(screen.getByText("4 modelos encontrados")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Aplicar" }));
    expect(screen.getByText("(4 modelos)")).toBeTruthy();
  });
});
