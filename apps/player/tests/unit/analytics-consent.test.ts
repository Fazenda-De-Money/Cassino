import { NextRequest } from "next/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { resolveAnalyticsConsent } from "@/lib/server/analytics-consent";
import { GET, POST } from "@/app/api/telemetry/route";

const req = (opts: { cookie?: boolean; headers?: Record<string, string>; method?: string; e?: string; body?: string } = {}) =>
  new NextRequest(`http://127.0.0.1:4122/api/telemetry${opts.e ? `?e=${opts.e}` : ""}`, {
    method: opts.method ?? "GET",
    body: opts.body,
    headers: { ...(opts.cookie === false ? {} : { cookie: "cz_player_access=tok; cz_player_csrf=c" }), "sec-fetch-site": "same-origin", ...opts.headers },
  });
const privacy = (user: string, optIn: number, updatedAt = "2026-12-10T00:00:00Z") =>
  new Response(JSON.stringify({ privacy: { user_id: user, analytics_opt_in: optIn, updated_at: updatedAt } }), { status: 200 });

describe("consentimento de telemetria aplicado no servidor", () => {
  beforeEach(() => { vi.stubEnv("PAM_INTERNAL_BFF_SECRET", "s".repeat(48)); vi.stubEnv("PAM_BASE_URL", "http://127.0.0.1:4123"); });
  afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

  it("desliga sem sessão, com GPC, com DNT, sem opt-in, com sessão expirada e com PAM fora", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(await resolveAnalyticsConsent(req({ cookie: false }))).toEqual({ enabled: false, reason: "NO_SESSION" });
    expect(await resolveAnalyticsConsent(req({ headers: { "sec-gpc": "1" } }))).toEqual({ enabled: false, reason: "PRIVACY_SIGNAL" });
    expect(await resolveAnalyticsConsent(req({ headers: { dnt: "1" } }))).toEqual({ enabled: false, reason: "PRIVACY_SIGNAL" });
    expect(fetchMock).not.toHaveBeenCalled(); // sinais de privacidade nem consultam o PAM
    fetchMock.mockResolvedValueOnce(privacy("u1", 0));
    expect(await resolveAnalyticsConsent(req())).toEqual({ enabled: false, reason: "NOT_GRANTED" });
    fetchMock.mockResolvedValueOnce(new Response("{}", { status: 401 }));
    expect(await resolveAnalyticsConsent(req())).toEqual({ enabled: false, reason: "NO_SESSION" });
    fetchMock.mockRejectedValueOnce(new Error("ECONNREFUSED"));
    expect(await resolveAnalyticsConsent(req())).toMatchObject({ enabled: false });
  });

  it("epoch muda com revogação/reconcessão e com troca de conta", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    fetchMock.mockResolvedValueOnce(privacy("u1", 1, "t1")).mockResolvedValueOnce(privacy("u1", 1, "t2")).mockResolvedValueOnce(privacy("u2", 1, "t1"));
    const a = await resolveAnalyticsConsent(req());
    const b = await resolveAnalyticsConsent(req());
    const c = await resolveAnalyticsConsent(req());
    expect(a.enabled && b.enabled && c.enabled).toBe(true);
    const epochs = [a, b, c].map((d) => (d.enabled ? d.epoch : ""));
    expect(new Set(epochs).size).toBe(3);
  });

  it("POST: lote de epoch antigo ou sem consentimento é descartado; válido é repassado", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const body = JSON.stringify({ events: [{ type: "page_view" }] });
    fetchMock.mockResolvedValueOnce(privacy("u1", 1, "t1"));
    const g = (await (await GET(req())).json()) as { enabled: boolean; epoch: string };
    expect(g.enabled).toBe(true);

    fetchMock.mockResolvedValueOnce(privacy("u1", 1, "t2")); // revogou e reconcedeu → fila antiga não passa
    const stale = await POST(req({ method: "POST", e: g.epoch, body }));
    expect(stale.status).toBe(204);
    expect(stale.headers.get("x-telemetry-dropped")).toBe("STALE_EPOCH");

    fetchMock.mockResolvedValueOnce(privacy("u1", 0, "t3")); // revogado
    expect((await POST(req({ method: "POST", e: g.epoch, body }))).headers.get("x-telemetry-dropped")).toBe("NOT_GRANTED");

    fetchMock.mockResolvedValueOnce(privacy("u1", 1, "t1")).mockResolvedValueOnce(new Response(null, { status: 202 }));
    const ok = await POST(req({ method: "POST", e: g.epoch, body }));
    expect(ok.status).toBe(202);
    expect(String(fetchMock.mock.calls.at(-1)?.[0])).toContain("/api/v1/internal/analytics/events");
    const internalCalls = fetchMock.mock.calls.filter((c) => String(c[0]).includes("/internal/analytics/events"));
    expect(internalCalls).toHaveLength(1); // só o lote válido chegou ao coletor
  });
});
