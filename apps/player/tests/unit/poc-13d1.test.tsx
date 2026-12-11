// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { NextRequest } from "next/server";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("@/lib/server/auth-session", () => ({
  requirePlayerGameAccess: vi.fn(async () => ({
    ok: true,
    actor: {
      id: "usr_synth_poc_test",
      email: "player@lab.igaming.test",
      syntheticHandle: "syn_test",
      displayName: "Player Test",
      role: "PLAYER",
      status: "ACTIVE",
      sessionId: "sess_test",
    },
  })),
}));

import { POST as postDemoRound } from "@/app/api/poc-13d1/demo-round/route";
import { GET as getSession } from "@/app/api/poc-13d1/session/route";
import { AnimatedFcredCounter, formatFcredMinor } from "@/components/poc-13d1/AnimatedFcredCounter";
import { NeutralResultOverlay } from "@/components/poc-13d1/NeutralResultOverlay";
import { POC_INITIAL_CREDITS_MINOR, createSyntheticSession, resolveSyntheticDemoRound } from "@/lib/poc-13d1/fixture-service";

afterEach(() => {
  cleanup();
});

describe("Mission 13D.1 PoC Full-Stack Fixtures, API, Counter & Overlay", () => {
  it("resolveSyntheticDemoRound calcula cenários sintéticos sem dinheiro real nem ledger", () => {
    const sess = createSyntheticSession();
    expect(sess.real_money_enabled).toBe(false);
    expect(sess.ledger_connected).toBe(false);
    expect(sess.initial_credits_minor).toBe(POC_INITIAL_CREDITS_MINOR);

    const r0 = resolveSyntheticDemoRound(0, POC_INITIAL_CREDITS_MINOR);
    expect(r0.demo_delta_minor).toBe(250);
    expect(r0.credits_after_minor).toBe(100250);
    expect(r0.event_book.schema_version).toBe("event-book-v1");

    const r1 = resolveSyntheticDemoRound(1, r0.credits_after_minor);
    expect(r1.demo_delta_minor).toBe(-1000);
    expect(r1.credits_after_minor).toBe(99250);
  });

  it("rotas /api/poc-13d1/session e demo-round respondem 200 e rejeitam 400 fail-closed", async () => {
    const resSess = await getSession(new NextRequest("http://127.0.0.1:3304/api/poc-13d1/session"));
    expect(resSess.status).toBe(200);
    const sJson = await resSess.json();
    expect(sJson.data_source).toBe("LOCAL_FIXTURE_BACKEND_13D1");

    const okReq = new NextRequest("http://127.0.0.1:3304/api/poc-13d1/demo-round", {
      method: "POST",
      body: JSON.stringify({ scenario_index: 0, current_credits_minor: 100000 }),
    });
    const resOk = await postDemoRound(okReq);
    expect(resOk.status).toBe(200);

    const badReq = new NextRequest("http://127.0.0.1:3304/api/poc-13d1/demo-round", {
      method: "POST",
      body: JSON.stringify({ scenario_index: 99, current_credits_minor: 100000 }),
    });
    const resBad = await postDemoRound(badReq);
    expect(resBad.status).toBe(400);
  });

  it("AnimatedFcredCounter e NeutralResultOverlay respeitam reducedMotion e fechamento acessível", () => {
    expect(formatFcredMinor(100250, false)).toBe("1.002,50");
    expect(formatFcredMinor(250, true)).toBe("+2,50");

    render(<AnimatedFcredCounter label="Créditos" valueMinor={100250} reducedMotion testId="cnt" />);
    expect(screen.getByTestId("cnt").textContent).toContain("1.002,50");

    let closed = false;
    render(
      <NeutralResultOverlay
        open
        onClose={() => {
          closed = true;
        }}
        returnFocusRef={{ current: null }}
        inertTargetId="non-existent"
        won
        ruleLabel="DOUBLE_CHERRY"
        combination="CHERRY|LEMON|CHERRY"
        multiplierRational="5/4"
        demoDeltaMinor={250}
        creditsAfterMinor={100250}
      />,
    );
    expect(screen.getByTestId("poc-neutral-result-overlay")).toBeTruthy();
    fireEvent.click(screen.getByRole("button", { name: "Continuar" }));
    expect(closed).toBe(true);
  });
});
