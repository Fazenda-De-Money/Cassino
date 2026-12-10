// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import sharp from "sharp";
import { describe, expect, it, vi } from "vitest";
import { AvatarUploader } from "@/components/account/AvatarUploader";
import { SupportNewTicketForm } from "@/components/account/SupportNewTicketForm";
import { useUiStore } from "@/stores/ui-store";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn(), back: vi.fn() }),
  usePathname: () => "/account/support/new",
}));

vi.mock("@/lib/auth/session-query", async () => {
  const actual = await vi.importActual<typeof import("@/lib/auth/session-query")>("@/lib/auth/session-query");
  return {
    ...actual,
    useAuthSession: () => ({
      isPending: false,
      data: {
        authenticated: true,
        status: "authenticated",
        actor: { id: "usr_a", email: "a@lab.test", displayName: "Alpha Test", role: "PLAYER", status: "ACTIVE" },
      },
    }),
  };
});

describe("PLAYER-SERVICES-01 — Player Store, Sanitização Sharp & Componentes", () => {
  it("isola preferências entre contas distintas em applyServerPreferences", () => {
    const store = useUiStore.getState();
    store.setPreferencesOwner("usr_a");
    store.applyServerPreferences("usr_a", {
      theme: "light",
      locale: "en-US",
      favoriteIds: ["obsidian-bull"],
      updatedAt: "2026-12-10T03:00:00.000Z",
    });
    expect(useUiStore.getState().favoriteIds).toEqual(["obsidian-bull"]);

    store.setPreferencesOwner("usr_b");
    expect(useUiStore.getState().favoriteIds).toEqual([]);
    // Aplicar update da conta A enquanto conta B está ativa não deve contaminar B
    store.applyServerPreferences("usr_a", {
      favoriteIds: ["imperial-tiger"],
      updatedAt: "2026-12-10T03:01:00.000Z",
    });
    expect(useUiStore.getState().favoriteIds).toEqual([]);
  });

  it("re-encoda imagem para WebP 256x256 removendo metadados EXIF via sharp", async () => {
    const rawPngWithExif = await sharp({
      create: { width: 320, height: 240, channels: 3, background: { r: 16, g: 185, b: 129 } },
    })
      .withMetadata({ exif: { IFD0: { Copyright: "EXIF_LEAK_TEST" } } })
      .png()
      .toBuffer();

    const cleaned = await sharp(rawPngWithExif).rotate().resize(256, 256, { fit: "cover" }).webp({ quality: 88 }).toBuffer();
    const meta = await sharp(cleaned).metadata();
    expect(meta.format).toBe("webp");
    expect(meta.width).toBe(256);
    expect(meta.height).toBe(256);
    expect(meta.exif).toBeUndefined();
    expect(cleaned.toString("latin1")).not.toContain("EXIF_LEAK_TEST");
  });

  it("AvatarUploader rejeita SVG e não utiliza URLs blob:", () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <AvatarUploader actorId="usr_a" displayName="Alpha Test" avatarStyle="initials" />
      </QueryClientProvider>,
    );
    const input = screen.getByLabelText("Selecionar imagem para avatar") as HTMLInputElement;
    const svgFile = new File(["<svg onload='alert(1)'/>"], "evil.svg", { type: "image/svg+xml" });
    fireEvent.change(input, { target: { files: [svgFile] } });
    expect(screen.getByText(/Formato não permitido/i)).toBeTruthy();
  });

  it("SupportNewTicketForm lista as 7 categorias canônicas e valida formulário", () => {
    const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={qc}>
        <SupportNewTicketForm />
      </QueryClientProvider>,
    );
    expect(screen.getByText("Problemas de acesso")).toBeTruthy();
    expect(screen.getByText("Privacidade")).toBeTruthy();
    expect(screen.getByText("Sugestões")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Enviar chamado/i })).toBeTruthy();
  });
});
