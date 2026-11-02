// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { AlertBanner } from "@/components/ui/AlertBanner";
import { Button } from "@/components/ui/Button";
import { ConnectivityBadge } from "@/components/ui/ConnectivityBadge";
import { DataTable } from "@/components/ui/DataTable";
import { ErrorBoundary } from "@/components/ui/ErrorBoundary";
import { Input } from "@/components/ui/FormFields";
import { Modal } from "@/components/ui/Modal";
import { Tooltip } from "@/components/ui/Tooltip";

afterEach(() => {
  cleanup();
});

describe("CORE_ZERO Design System UI components", () => {
  it("associa label, hint e erro acessivelmente no Input", () => {
    render(<Input label="Identificador sintético" hint="Sem documentos reais" error="Campo obrigatório" />);
    const input = screen.getByLabelText("Identificador sintético");
    expect(input.getAttribute("aria-invalid")).toBe("true");
    expect(screen.getByRole("alert").textContent).toBe("Campo obrigatório");
  });

  it("renderiza tabela com caption acessível e fallback vazio", () => {
    const { rerender } = render(
      <DataTable
        caption="Registros experimentais"
        rows={[]}
        rowKey={(r: { id: string }) => r.id}
        columns={[{ key: "id", header: "ID", render: (r) => r.id }]}
      />,
    );
    expect(screen.getByText("Nenhum registro encontrado")).toBeTruthy();

    rerender(
      <DataTable
        caption="Registros experimentais"
        rows={[{ id: "mod-01" }]}
        rowKey={(r) => r.id}
        columns={[{ key: "id", header: "ID", render: (r) => r.id }]}
      />,
    );
    expect(screen.getByText("Registros experimentais")).toBeTruthy();
    expect(screen.getByText("mod-01")).toBeTruthy();
  });

  it("fecha Modal ao pressionar Escape", () => {
    const onClose = vi.fn();
    render(
      <Modal open title="Confirmação" onClose={onClose}>
        <p>Conteúdo</p>
      </Modal>,
    );
    expect(screen.getByRole("dialog")).toBeTruthy();
    fireEvent.keyDown(window, { key: "Escape" });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("abre Tooltip por foco de teclado e captura erros no ErrorBoundary", () => {
    const Crash = () => {
      throw new Error("falha controlada");
    };
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <div>
        <Tooltip label="Ajuda FCRED" content="Créditos fictícios sem valor monetário" />
        <ErrorBoundary>
          <Crash />
        </ErrorBoundary>
      </div>,
    );
    const trigger = screen.getByLabelText("Ajuda FCRED");
    fireEvent.focus(trigger);
    expect(screen.getByRole("tooltip").textContent).toContain("Créditos fictícios");
    expect(screen.getByRole("alert").textContent).toContain("falha controlada");
    spy.mockRestore();
  });

  it("exibe selos de conectividade e botões com loading acessível", () => {
    render(
      <div>
        <ConnectivityBadge status="UNAVAILABLE" />
        <AlertBanner kind="warning" title="Modo offline" />
        <Button loading>Processando</Button>
      </div>,
    );
    expect(screen.getByText("UNAVAILABLE")).toBeTruthy();
    expect(screen.getByText("Modo offline")).toBeTruthy();
    expect(screen.getByRole("button").getAttribute("aria-busy")).toBe("true");
  });
});
