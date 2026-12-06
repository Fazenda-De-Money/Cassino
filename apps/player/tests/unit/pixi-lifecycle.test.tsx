// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RendererErrorBoundary } from "@/components/renderer/RendererErrorBoundary";
import { EmeraldStageWorkspace } from "@/components/presentation-05d/EmeraldStageWorkspace";
import {
  attachContextLossHandlers,
  createPixiTeardownController,
  detectWebGlSupport,
  hasWebGlRuntimeApi,
  resetWebGlSupportCacheForTests,
  resolvePixiRuntimeConfig,
} from "@/lib/renderer/pixi-lifecycle";

afterEach(() => {
  cleanup();
  resetWebGlSupportCacheForTests();
  vi.restoreAllMocks();
});

describe("PixiJS v8 Lifecycle, Resolution Cap & Fallback", () => {
  it("limita resolution em no máximo 2 mesmo em telas retina 3x e aplica maxFps", () => {
    expect(resolvePixiRuntimeConfig({ devicePixelRatio: 3, maxFps: 60 }).resolution).toBe(2);
    expect(resolvePixiRuntimeConfig({ devicePixelRatio: 1.5, maxFps: 30 })).toMatchObject({
      resolution: 1.5,
      maxFps: 30,
      preference: "webgl",
    });
  });

  it("destrói instância Pixi mesmo se componente desmontar antes de registerApp", () => {
    const controller = createPixiTeardownController();
    const destroyMock = vi.fn();
    const detachMock = vi.fn();

    controller.dispose();
    const registered = controller.registerApp({ destroy: destroyMock }, detachMock);
    expect(registered).toBe(false);
    expect(detachMock).toHaveBeenCalledTimes(1);
    expect(destroyMock).toHaveBeenCalledWith(
      { removeView: true },
      { children: true, texture: true, textureSource: true },
    );
  });

  it("aciona callback de fallback ao receber webglcontextlost e remove listener no cleanup", () => {
    const canvas = document.createElement("canvas");
    const onLost = vi.fn();
    const detach = attachContextLossHandlers(canvas, onLost);

    const evt = new Event("webglcontextlost", { cancelable: true });
    canvas.dispatchEvent(evt);
    expect(onLost).toHaveBeenCalledTimes(1);

    detach();
    canvas.dispatchEvent(new Event("webglcontextlost", { cancelable: true }));
    expect(onLost).toHaveBeenCalledTimes(1);
  });

  it("isola erro no RendererErrorBoundary exibindo fallback SVG e botão de recuperação", () => {
    const BrokenRenderer = () => {
      throw new Error("Simulated WebGL crash");
    };
    const errorSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    render(
      <RendererErrorBoundary fallback={<div>SVG Fallback OK</div>}>
        <BrokenRenderer />
      </RendererErrorBoundary>,
    );
    expect(screen.getByTestId("renderer-error-fallback")).toBeTruthy();
    expect(screen.getByText("SVG Fallback OK")).toBeTruthy();
    expect(screen.getByRole("button", { name: /Recarregar visualizador WebGL/i })).toBeTruthy();
    errorSpy.mockRestore();
  });

  it("mantém coinflip em SVG acessível com badge DATA_SOURCE explícito", () => {
    render(<EmeraldStageWorkspace initialModelId="coinflip" embedded />);
    expect(screen.getByTestId("coinflip-stage")).toBeTruthy();
    expect(screen.getByTestId("data-source-badge")).toBeTruthy();
  });

  it("inicia roulette_eu sem fallback forçado sob CSP estrita e alterna para fallback SVG acessível", async () => {
    render(<EmeraldStageWorkspace initialModelId="roulette_eu" embedded />);
    const toggleBtn = screen.getByTestId("toggle-fallback-btn");
    expect(toggleBtn.getAttribute("aria-pressed")).toBe("false");
    expect(screen.queryByTestId("fallback-active-notice")).toBeNull();
    fireEvent.click(toggleBtn);
    expect(toggleBtn.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByTestId("fallback-active-notice")).toBeTruthy();
    expect(await screen.findByTestId("roulette-svg-stage")).toBeTruthy();
  });

  it("evita sondagem de contexto no check de runtime e libera WEBGL_lose_context no detect", () => {
    expect(hasWebGlRuntimeApi()).toBe(false);
    expect(detectWebGlSupport()).toBe(false);
    const origGetCtx = HTMLCanvasElement.prototype.getContext;
    const origNav = Object.getOwnPropertyDescriptor(navigator, "userAgent");
    Object.defineProperty(navigator, "userAgent", { value: "Mozilla/5.0 Chrome/158", configurable: true });
    const loseContext = vi.fn();
    vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(
      (() => ({ getExtension: () => ({ loseContext }) })) as unknown as typeof HTMLCanvasElement.prototype.getContext,
    );
    resetWebGlSupportCacheForTests();
    const g = globalThis as { WebGL2RenderingContext?: unknown };
    const hadGl = "WebGL2RenderingContext" in g;
    const prevGl = g.WebGL2RenderingContext;
    g.WebGL2RenderingContext = function MockWebGL2() {};
    expect(hasWebGlRuntimeApi()).toBe(true);
    expect(detectWebGlSupport()).toBe(true);
    expect(loseContext).toHaveBeenCalledTimes(1);
    if (hadGl) g.WebGL2RenderingContext = prevGl;
    else delete g.WebGL2RenderingContext;
    if (origNav) Object.defineProperty(navigator, "userAgent", origNav);
    HTMLCanvasElement.prototype.getContext = origGetCtx;
  });
});
