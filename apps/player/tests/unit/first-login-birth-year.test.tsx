// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FirstLoginBirthYearModal } from "@/components/account/FirstLoginBirthYearModal";

function renderWithQuery(open: boolean, onLogout = vi.fn(async () => {})) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <FirstLoginBirthYearModal open={open} onLogout={onLogout} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response(JSON.stringify({ profile: { declared_birth_year: 1995 } }), { status: 200 })),
  );
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("FirstLoginBirthYearModal", () => {
  it("não renderiza quando open=false", () => {
    renderWithQuery(false);
    expect(screen.queryByRole("dialog")).toBeNull();
  });

  it("valida idade mínima de 18 anos inline e bloqueia envio", () => {
    const fetchMock = vi.mocked(fetch);
    renderWithQuery(true);
    const input = screen.getByLabelText("Ano de nascimento");
    fireEvent.change(input, { target: { value: "2015" } });
    fireEvent.submit(input.closest("form")!);

    expect(screen.getByRole("alert").textContent).toMatch(/maiores de 18 anos/i);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("envia PATCH /api/pam/profile ao confirmar ano válido", async () => {
    const fetchMock = vi.mocked(fetch);
    renderWithQuery(true);
    const input = screen.getByLabelText("Ano de nascimento");
    fireEvent.change(input, { target: { value: "1995" } });
    fireEvent.click(screen.getByRole("button", { name: /Confirmar e continuar/i }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("/api/pam/profile");
    expect(init?.method).toBe("PATCH");
    expect(init?.body).toBe(JSON.stringify({ declaredBirthYear: 1995 }));
  });
});
