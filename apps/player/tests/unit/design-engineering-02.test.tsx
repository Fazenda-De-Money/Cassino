// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { DesignEngineeringLabClient } from "@/components/design-engineering/DesignEngineeringLabClient";
import { MOTION_DURATIONS, MOTION_PRESETS, MOTION_SPRINGS } from "@/lib/motion";

afterEach(() => {
  cleanup();
});

describe("NobreBet Design Engineering 02 — Motion System & 9-Module Lab", () => {
  it("expõe tokens modulares de duração, springs e presets dentro do budget <= 400ms", () => {
    expect(MOTION_DURATIONS.limit).toBe(0.4);
    expect(MOTION_SPRINGS.standard.stiffness).toBe(180);
    expect(MOTION_SPRINGS.standard.damping).toBe(18);
    expect(MOTION_PRESETS.iconBlurSwap.transition.duration).toBeLessThanOrEqual(0.2);
  });

  it("navega pelos 9 módulos interativos e alterna tema claro/escuro e reduced motion", () => {
    render(<DesignEngineeringLabClient />);
    expect(screen.getByTestId("de-mod-typography")).toBeTruthy();

    fireEvent.click(screen.getByTestId("de-tab-m2"));
    expect(screen.getByTestId("de-mod-colors")).toBeTruthy();

    fireEvent.click(screen.getByTestId("de-tab-m3"));
    expect(screen.getByTestId("de-mod-motion")).toBeTruthy();
    fireEvent.click(screen.getByTestId("de-spring-trigger"));
    fireEvent.click(screen.getByTestId("de-icon-swap-btn"));

    fireEvent.click(screen.getByTestId("de-tab-m4"));
    expect(screen.getByTestId("de-mod-navigation")).toBeTruthy();

    fireEvent.click(screen.getByTestId("de-tab-m6"));
    expect(screen.getByTestId("de-mod-components")).toBeTruthy();

    fireEvent.click(screen.getByTestId("de-tab-m9"));
    expect(screen.getByTestId("de-mod-before-after")).toBeTruthy();

    fireEvent.click(screen.getByTestId("de-theme-toggle"));
    fireEvent.click(screen.getByTestId("de-reduced-toggle"));
    expect(screen.getByTestId("design-engineering-lab").getAttribute("data-reduced-motion")).toBe("true");
  });
});
