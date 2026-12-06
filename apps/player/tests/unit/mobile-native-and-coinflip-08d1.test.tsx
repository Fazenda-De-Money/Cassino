// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EmeraldCoinStage } from "@/components/presentation-05d/models/EmeraldCoinStage";
import { Input, Select } from "@/components/ui/FormFields";
import { runCompositorAnimation } from "@/lib/motion/motion-tokens";

describe("Mobile Native Polish & CoinFlip 60 FPS (Mission 08D.1)", () => {
  afterEach(() => cleanup());

  it("anima CoinFlip 3D apenas com transform no compositor sem mutar textContent em rAF", () => {
    const listeners: Array<(p: number) => void> = [];
    const subscribeProgress = (cb: (p: number) => void) => {
      listeners.push(cb);
      return () => {
        listeners.length = 0;
      };
    };

    render(
      <EmeraldCoinStage
        face="COROA"
        choice="CARA"
        won={false}
        visualState="PLAYING"
        progress={0}
        subscribeProgress={subscribeProgress}
        reducedMotion={false}
        useFallback={false}
        accessibleText="Face COROA sorteada"
      />,
    );

    const body = screen.getByTestId("coinflip-3d-body");
    const textsBefore = Array.from(body.querySelectorAll("text")).map((n) => n.textContent);
    expect(textsBefore).toEqual(["CARA", "COROA"]);

    listeners.forEach((cb) => cb(0.5));
    expect(body.style.transform).toContain("translate3d(");
    expect(body.style.transform).toContain("rotateY(");
    listeners.forEach((cb) => cb(1));
    expect(body.style.transform).toContain("rotateY(1260.00deg)");

    const textsAfter = Array.from(body.querySelectorAll("text")).map((n) => n.textContent);
    expect(textsAfter).toEqual(["CARA", "COROA"]);
  });

  it("aplica font-size >= 16px (text-base) e altura >= 48px (min-h-12) em Input e Select", () => {
    render(
      <div>
        <Input label="E-mail" type="email" />
        <Select label="Região">
          <option value="BR-LAB">BR-LAB</option>
        </Select>
      </div>,
    );

    const input = screen.getByLabelText("E-mail");
    const select = screen.getByLabelText("Região");
    expect(input.className).toContain("text-base");
    expect(input.className).toContain("min-h-12");
    expect(select.className).toContain("text-base");
    expect(select.className).toContain("min-h-12");
  });

  it("interrompe animação WAAPI anterior e respeita reducedMotion", () => {
    const el = document.createElement("div");
    const cancel = vi.fn();
    el.animate = vi.fn(() => ({ cancel }) as unknown as Animation);

    runCompositorAnimation(el, [{ opacity: 0 }, { opacity: 1 }], { durationMs: 180 });
    runCompositorAnimation(el, [{ opacity: 1 }, { opacity: 0 }], { durationMs: 180 });
    expect(cancel).toHaveBeenCalledTimes(1);

    const skipped = runCompositorAnimation(el, [{ opacity: 0 }, { opacity: 1 }], {
      durationMs: 180,
      reducedMotion: true,
    });
    expect(skipped).toBeNull();
  });
});
