export interface PixiRuntimeConfig {
  resolution: number;
  maxFps: 30 | 60;
  preference: "webgl";
  antialias: boolean;
  powerPreference: "high-performance";
}

export interface PixiDisposableApp {
  canvas?: HTMLCanvasElement;
  destroy: (
    removeView?: boolean | { removeView?: boolean },
    stageOptions?: { children?: boolean; texture?: boolean; textureSource?: boolean },
  ) => void;
}

let cachedWebGlSupport: boolean | null = null;

export function hasWebGlRuntimeApi(): boolean {
  if (typeof window === "undefined" || typeof document === "undefined") return false;
  if (typeof navigator !== "undefined" && /jsdom/i.test(navigator.userAgent)) return false;
  return (
    typeof WebGL2RenderingContext !== "undefined" ||
    typeof WebGLRenderingContext !== "undefined"
  );
}

export function detectWebGlSupport(): boolean {
  if (!hasWebGlRuntimeApi()) return false;
  if (cachedWebGlSupport !== null) return cachedWebGlSupport;
  try {
    const canvas = document.createElement("canvas");
    const gl =
      canvas.getContext("webgl2", { failIfMajorPerformanceCaveat: false }) ??
      canvas.getContext("webgl", { failIfMajorPerformanceCaveat: false });
    cachedWebGlSupport = Boolean(gl);
    if (gl && typeof gl.getExtension === "function") {
      (gl.getExtension("WEBGL_lose_context") as { loseContext?: () => void } | null)?.loseContext?.();
    }
    return cachedWebGlSupport;
  } catch {
    cachedWebGlSupport = false;
    return false;
  }
}

export function resetWebGlSupportCacheForTests(): void {
  cachedWebGlSupport = null;
}

export function resolvePixiRuntimeConfig(opts?: {
  devicePixelRatio?: number;
  maxFps?: 30 | 60;
}): PixiRuntimeConfig {
  const rawDpr =
    opts?.devicePixelRatio ?? (typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1);
  const safeDpr = Number.isFinite(rawDpr) && rawDpr > 0 ? rawDpr : 1;
  return {
    resolution: Math.min(safeDpr, 2),
    maxFps: opts?.maxFps === 30 ? 30 : 60,
    preference: "webgl",
    antialias: true,
    powerPreference: "high-performance",
  };
}

export function attachContextLossHandlers(
  canvas: HTMLCanvasElement,
  onLost: () => void,
  onRestored?: () => void,
): () => void {
  const handleLost = (event: Event) => {
    if (event.cancelable) event.preventDefault();
    onLost();
  };
  const handleRestored = () => {
    onRestored?.();
  };
  canvas.addEventListener("webglcontextlost", handleLost);
  canvas.addEventListener("webglcontextrestored", handleRestored);
  return () => {
    canvas.removeEventListener("webglcontextlost", handleLost);
    canvas.removeEventListener("webglcontextrestored", handleRestored);
  };
}

export function createPixiTeardownController() {
  let disposed = false;
  let appRef: PixiDisposableApp | null = null;
  let cleanupListeners: (() => void) | null = null;

  const dispose = () => {
    if (disposed) return;
    disposed = true;
    cleanupListeners?.();
    cleanupListeners = null;
    if (appRef) {
      try {
        appRef.destroy({ removeView: true }, { children: true, texture: true, textureSource: true });
      } catch {
        // Ignora erro de WebGL durante limpeza em contextos já perdidos
      }
      appRef = null;
    }
  };

  const registerApp = (app: PixiDisposableApp, detachListeners?: () => void): boolean => {
    if (disposed) {
      detachListeners?.();
      try {
        app.destroy({ removeView: true }, { children: true, texture: true, textureSource: true });
      } catch {
        // Instância criada após unmount já foi descartada com segurança
      }
      return false;
    }
    appRef = app;
    cleanupListeners = detachListeners ?? null;
    return true;
  };

  return {
    isDisposed: () => disposed,
    registerApp,
    dispose,
  };
}

export async function loadLocalPixiTexture(
  PIXI: typeof import("pixi.js"),
  url: string,
): Promise<import("pixi.js").Texture> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => {
      const done = () => {
        try {
          resolve(PIXI.Texture.from(img));
        } catch (err) {
          reject(err);
        }
      };
      if (typeof img.decode === "function") {
        img.decode().then(done, done);
      } else {
        done();
      }
    };
    img.onerror = () => reject(new Error(`Falha ao carregar textura local: ${url}`));
    img.src = url;
  });
}
