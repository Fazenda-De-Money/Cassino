import { NextRequest } from "next/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/server/auth-session", () => ({
  requirePlayerGameAccess: vi.fn(async () => ({
    ok: true,
    actor: {
      id: "usr_synth_crash_test",
      email: "player@lab.igaming.test",
      syntheticHandle: "syn_test",
      displayName: "Player Test",
      role: "PLAYER",
      status: "ACTIVE",
      sessionId: "sess_test",
    },
  })),
}));

import { POST } from "@/app/api/play/arcade/route";

describe("Isolamento Arcade Crash (AUDIT-A-CRIT-008)", () => {
  it("POST /api/play/arcade bloqueia crash_start e crash_settle com 410 sem vazar crashPointX100", async () => {
    const startReq = new NextRequest("http://127.0.0.1:3002/api/play/arcade", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        host: "127.0.0.1:3002",
        origin: "http://127.0.0.1:3002",
      },
      body: JSON.stringify({ action: "crash_start", stakeMinor: 1000 }),
    });
    const startRes = await POST(startReq);
    const startBody = await startRes.text();
    expect(startRes.status).toBe(410);
    expect(startBody).not.toContain("crashPointX100");

    const settleReq = new NextRequest("http://127.0.0.1:3002/api/play/arcade", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        host: "127.0.0.1:3002",
        origin: "http://127.0.0.1:3002",
      },
      body: JSON.stringify({ action: "crash_settle", gameId: "crash-123", cashedOutAtX100: 200 }),
    });
    const settleRes = await POST(settleReq);
    const settleBody = await settleRes.text();
    expect(settleRes.status).toBe(410);
    expect(settleBody).not.toContain("crashPointX100");
  });
});
