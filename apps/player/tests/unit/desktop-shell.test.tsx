// @vitest-environment jsdom
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { ResponsiveContainer } from "@/components/layout/ResponsiveContainer";

afterEach(() => cleanup());

describe("ResponsiveContainer", () => {
  it("renderiza ResponsiveContainer centralizado até 1280px", () => {
    const { container } = render(
      <ResponsiveContainer as="main" id="main-content">
        <p>Conteúdo</p>
      </ResponsiveContainer>,
    );
    const el = container.querySelector('[data-shell-container="responsive"]');
    expect(el?.tagName).toBe("MAIN");
    expect(el?.className).toContain("max-w-[1280px]");
  });
});
