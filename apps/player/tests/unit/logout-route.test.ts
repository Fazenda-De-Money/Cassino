import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/auth/logout/route";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

function logoutReq(headers: Record<string, string>) {
  return new NextRequest("http://127.0.0.1:3622/api/auth/logout", {
    method: "POST",
    headers: { host: "127.0.0.1:3622", cookie: "cz_player_access=a; cz_player_csrf=t", ...headers },
  });
}
const clearsCookies = (res: Response) => res.headers.getSetCookie().some((c) => /Max-Age=0|Expires=Thu, 01 Jan 1970/i.test(c));

describe("POST /api/auth/logout", () => {
  it("logout recusado por CSRF/Origin (403) não apaga cookies — sessão continua válida no PAM", async () => {
    globalThis.fetch = vi.fn() as unknown as typeof fetch;
    const res = await POST(logoutReq({ origin: "https://evil.example", "sec-fetch-site": "cross-site" }));
    expect(res.status).toBe(403);
    expect(clearsCookies(res)).toBe(false);
    expect(globalThis.fetch).not.toHaveBeenCalled();
  });

  it("logout aceito apaga os cookies de sessão", async () => {
    globalThis.fetch = vi.fn().mockResolvedValue(new Response(JSON.stringify({ ok: true }), { status: 200, headers: { "content-type": "application/json" } })) as unknown as typeof fetch;
    const res = await POST(logoutReq({ origin: "http://127.0.0.1:3622", "sec-fetch-site": "same-origin", "x-csrf-token": "t" }));
    expect(res.status).toBe(200);
    expect(clearsCookies(res)).toBe(true);
  });
});
