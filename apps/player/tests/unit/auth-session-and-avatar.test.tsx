// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { Avatar, extractInitials } from "@/components/ui/Avatar";
import { AUTH_QUERY_KEYS, fetchAuthSession, parseAuthSessionPayload, useAuthSession } from "@/lib/auth/session-query";

describe("Avatar defensivo", () => {
  it("extrai iniciais com segurança mesmo para valores ausentes ou inválidos", () => {
    expect(extractInitials("Maria Clara Silva")).toBe("MS");
    expect(extractInitials("Salombras")).toBe("SA");
    expect(extractInitials("")).toBe("");
    expect(extractInitials("   ")).toBe("");
    expect(extractInitials(undefined)).toBe("");
    expect(extractInitials(null)).toBe("");
  });

  it("renderiza fallback consistente para nome ausente, loading, sessão expirada e imagem quebrada", () => {
    const { container, rerender } = render(<Avatar name={undefined} />);
    expect(container.querySelector("[data-avatar-state='fallback']")).toBeTruthy();

    rerender(<Avatar loading name="Maria Silva" />);
    expect(container.querySelector("[data-avatar-state='loading']")).toBeTruthy();

    rerender(<Avatar expired name="Maria Silva" />);
    expect(container.querySelector("[data-avatar-state='expired']")).toBeTruthy();

    rerender(<Avatar name="Maria Silva" src="/broken-avatar.png" />);
    const img = container.querySelector("img");
    expect(img).toBeTruthy();
    if (img) fireEvent.error(img);
    expect(container.querySelector("[data-avatar-state='ready']")?.textContent).toBe("MS");
  });
});

describe("Contrato canônico de sessão (AUTH_QUERY_KEYS)", () => {
  it("normaliza payload válido e rejeita resposta malformada sem quebrar o cache", () => {
    const ok = parseAuthSessionPayload({
      actor: { id: "usr_1", email: "alpha@lab.test", displayName: "Alpha Player", role: "PLAYER", status: "ACTIVE" },
    });
    expect(ok.authenticated).toBe(true);
    expect(ok.actor?.displayName).toBe("Alpha Player");

    const missingName = parseAuthSessionPayload({
      actor: { id: "usr_2", email: "semnome@lab.test", displayName: "", role: "PLAYER", status: "ACTIVE" },
    });
    expect(missingName.authenticated).toBe(true);
    expect(missingName.actor?.displayName).toBe("semnome");

    expect(parseAuthSessionPayload(null).status).toBe("unauthenticated");
    expect(parseAuthSessionPayload({ bad: true }).actor).toBeNull();
  });

  it("trata 401 como expirado e compartilha a mesma query key sem colisão entre shell e conta", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ actor: { id: "usr_3", email: "p@lab.test", displayName: "Jogador Teste", role: "PLAYER", status: "ACTIVE", mfaEnabled: false } }), { status: 200 }),
    );

    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    function ConsumerOne() {
      const q = useAuthSession();
      return <Avatar name={q.data?.actor?.displayName} loading={q.isPending} expired={q.data?.status === "expired"} />;
    }
    function ConsumerTwo() {
      const q = useAuthSession();
      return <span data-testid="c2">{q.data?.actor?.email ?? "anon"}</span>;
    }

    render(
      <QueryClientProvider client={qc}>
        <ConsumerOne />
        <ConsumerTwo />
      </QueryClientProvider>,
    );

    await waitFor(() => expect(screen.getByTestId("c2").textContent).toBe("p@lab.test"));
    expect(qc.getQueryData(AUTH_QUERY_KEYS.session)).toMatchObject({ authenticated: true, status: "authenticated" });

    fetchSpy.mockResolvedValueOnce(new Response(JSON.stringify({ error: "expired" }), { status: 401 }));
    const expired = await fetchAuthSession();
    expect(expired).toEqual({ authenticated: false, actor: null, status: "expired" });
    fetchSpy.mockRestore();
  });
});
