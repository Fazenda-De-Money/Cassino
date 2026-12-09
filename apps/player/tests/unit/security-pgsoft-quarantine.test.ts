import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/pg/launch/route";
import { DESKTOP_PRIMARY_NAV_ITEMS, SHELL_NAV_GROUPS } from "@/config/navigation";

describe("Quarentena PGSoft-H5 (MISSION SECURITY-01)", () => {
  it("POST /api/pg/launch retorna 410 Gone fail-closed sem chamar serviço externo", async () => {
    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const req = new NextRequest("http://127.0.0.1:3002/api/pg/launch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ gameCode: "fortune-tiger" }),
    });

    const res = await POST(req);
    const body = (await res.json()) as { error?: string };

    expect(res.status).toBe(410);
    expect(body.error).toBe("PGSOFT_SERVICE_QUARANTINED");
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it("removeu o item pgsoft da navegação ativa do player", () => {
    expect(DESKTOP_PRIMARY_NAV_ITEMS.some((item) => item.id === "pgsoft")).toBe(false);
    expect(SHELL_NAV_GROUPS.flatMap((g) => g.items).some((item) => item.id === "pgsoft")).toBe(false);
  });
});
