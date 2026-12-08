// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EmeraldStorybook } from "@/components/storybook/EmeraldStorybook";
import { Avatar, extractInitials } from "@/components/ui/Avatar";
import { CheckboxField, PasswordInput } from "@/components/ui/FormFields";
import { Tabs } from "@/components/ui/Tabs";
import { resolveSafeRedirectPath } from "@/lib/auth/safe-redirect";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/storybook",
  useSearchParams: () => new URLSearchParams(),
}));

import LoginPage from "@/app/login/page";
import RecoverPage from "@/app/recover/page";
import RegisterPage from "@/app/register/page";

function renderWithQuery(ui: React.ReactElement) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={qc}>{ui}</QueryClientProvider>);
}

afterEach(() => {
  cleanup();
});

describe("CORE_ZERO 05C — Identidade Esmeralda e Storybook", () => {
  it("resolveSafeRedirectPath bloqueia open redirects e aceita caminhos internos", () => {
    expect(resolveSafeRedirectPath("/profile")).toBe("/profile");
    expect(resolveSafeRedirectPath("//evil.test/steal")).toBe("/wallet");
    expect(resolveSafeRedirectPath("https://evil.test")).toBe("/wallet");
    expect(resolveSafeRedirectPath("/login")).toBe("/wallet");
    expect(resolveSafeRedirectPath("/\\evil")).toBe("/wallet");
  });

  it("PasswordInput alterna visibilidade, CheckboxField exibe alerta e Avatar extrai iniciais", () => {
    render(
      <div>
        <PasswordInput label="Senha secreta" defaultValue="LabSegura#123" />
        <CheckboxField label="Termos do lab" checked={false} onChange={() => {}} error="Aceite obrigatório" />
        <Avatar name="Joana Almeida" size="md" />
      </div>,
    );

    const input = screen.getByLabelText("Senha secreta") as HTMLInputElement;
    const toggle = screen.getByRole("button", { name: "Mostrar caracteres digitados" });
    expect(input.type).toBe("password");
    fireEvent.click(toggle);
    expect(input.type).toBe("text");
    expect(screen.getByRole("alert").textContent).toBe("Aceite obrigatório");
    expect(extractInitials("Joana Almeida")).toBe("JA");
  });

  it("Tabs navega por teclado ignorando aba desabilitada", () => {
    render(
      <Tabs
        ariaLabel="Abas de teste"
        items={[
          { id: "a", label: "Aba A", content: <p>Conteúdo A</p> },
          { id: "b", label: "Aba B", disabled: true, content: <p>Bloqueado</p> },
          { id: "c", label: "Aba C", content: <p>Conteúdo C</p> },
        ]}
      />,
    );

    const tabA = screen.getByRole("tab", { name: "Aba A" });
    tabA.focus();
    fireEvent.keyDown(tabA, { key: "ArrowRight" });
    expect(screen.getByText("Conteúdo C")).toBeTruthy();
  });

  it("Login valida campos sem gravar tokens no localStorage e Register omite papel admin", () => {
    const spySetItem = vi.spyOn(Storage.prototype, "setItem");
    renderWithQuery(<LoginPage />);

    fireEvent.click(screen.getByRole("button", { name: "Entrar" }));
    expect(screen.getAllByRole("alert").length).toBeGreaterThan(0);
    expect(spySetItem).not.toHaveBeenCalled();
    spySetItem.mockRestore();

    cleanup();
    renderWithQuery(<RegisterPage />);
    expect(screen.queryByRole("combobox", { name: /papel|role/i })).toBeNull();
    expect(screen.queryByText(/\b(SUPER_ADMIN|ADMIN)\b/)).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Cadastrar" }));
    expect(screen.getAllByRole("alert").some((el) => /termos/i.test(el.textContent ?? ""))).toBe(true);
  });

  it("Recover exibe solicitação segura e Storybook renderiza as 11 categorias", () => {
    renderWithQuery(<RecoverPage />);
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Recuperar acesso");

    cleanup();
    render(<EmeraldStorybook />);
    for (const title of [
      "1. Botões",
      "2. Inputs e Campos de Senha",
      "3. Selects",
      "4. Cards",
      "5. Modais",
      "6. Skeletons",
      "7. Toasts",
      "8. Empty States",
      "9. Error States",
      "10. Tabs",
      "11. Tooltips",
    ]) {
      expect(screen.getByText(title)).toBeTruthy();
    }
  });
});
