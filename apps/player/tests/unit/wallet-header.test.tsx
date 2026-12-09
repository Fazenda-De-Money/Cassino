// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { WalletHeader } from "@/components/layout/canonical/WalletHeader";

vi.mock("next/navigation", () => ({ usePathname: () => "/catalog" }));

function wrap(node: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{node}</QueryClientProvider>);
}

beforeEach(() => window.localStorage.clear());
afterEach(() => cleanup());

describe("WalletHeader", () => {
  it("mostra o saldo disponível com unidade FCRED e atalho de depósito com contexto", () => {
    wrap(<WalletHeader preview={{ kind: "WALLET_AVAILABLE", label: "1.234,56 FCRED" }} />);
    expect(screen.getByRole("button", { name: /saldo 1\.234,56 FCRED/ })).toBeTruthy();
    expect(screen.getByRole("link", { name: "Depositar" }).getAttribute("href")).toBe("/wallet/deposit?from=%2Fcatalog");
  });

  it.each([
    ["WALLET_ERROR", /Erro no saldo/],
    ["WALLET_UNAVAILABLE", /Indisponível/],
  ] as const)("no estado %s nunca exibe R$ 0,00 nem saldo inventado", (kind, text) => {
    const { container } = wrap(<WalletHeader preview={{ kind }} />);
    expect(container.textContent).toMatch(text);
    expect(container.textContent).not.toMatch(/0,00|R\$/);
  });

  it("abre o menu, oculta o valor e fecha com Escape devolvendo o foco", () => {
    wrap(<WalletHeader preview={{ kind: "WALLET_AVAILABLE", label: "50,00 FCRED" }} />);
    const trigger = screen.getByRole("button", { name: /Carteira demonstrativa/ });
    fireEvent.click(trigger);
    expect(screen.getByRole("dialog", { name: "Carteira demonstrativa" })).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Ocultar saldo" }));
    expect(screen.getAllByLabelText("Saldo oculto").length).toBeGreaterThan(0);
    expect(document.body.textContent).not.toMatch(/50,00/);
    fireEvent.keyDown(document, { key: "Escape" });
    expect(screen.queryByRole("dialog")).toBeNull();
    expect(document.activeElement).toBe(trigger);
  });
});
