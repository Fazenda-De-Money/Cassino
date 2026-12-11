import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchAuthSession } from "@/lib/auth/session-query";

function responseWithSpy(status: number) {
  const cancel = vi.fn();
  const body = new ReadableStream({ start: (c) => c.enqueue(new TextEncoder().encode("{}")), cancel });
  return { res: new Response(body, { status }), cancel };
}

describe("fetchAuthSession libera o corpo de respostas sem sessão", () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each([
    [401, "expired"],
    [403, "expired"],
    [502, "error"],
  ])("status %i → %s e corpo cancelado", async (status, expected) => {
    const { res, cancel } = responseWithSpy(status);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(res));
    const out = await fetchAuthSession();
    expect(out.status).toBe(expected);
    expect(out.authenticated).toBe(false);
    await Promise.resolve();
    expect(cancel).toHaveBeenCalled();
  });
});
