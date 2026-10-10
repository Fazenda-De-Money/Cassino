/**
 * Loop de animação que continua avançando quando a aba/janela é minimizada.
 * `requestAnimationFrame` é suspenso pelo navegador em segundo plano; ao detectar
 * `document.hidden`, alterna automaticamente para `setTimeout` mantendo timestamps reais (`performance.now()`).
 */
export function startBackgroundSafeLoop(
  onFrame: (nowMs: number) => boolean,
  hiddenIntervalMs = 50,
): () => void {
  let stopped = false;
  let rafId: number | null = null;
  let timerId: number | null = null;
  const hasDocument = typeof document !== "undefined";

  const clearPending = () => {
    if (rafId !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (timerId !== null && typeof window !== "undefined") {
      window.clearTimeout(timerId);
      timerId = null;
    }
  };

  let onVisibilityChange: (() => void) | null = null;

  const stop = () => {
    if (stopped) return;
    stopped = true;
    clearPending();
    if (hasDocument && onVisibilityChange) {
      document.removeEventListener("visibilitychange", onVisibilityChange);
      onVisibilityChange = null;
    }
  };

  const scheduleNext = () => {
    if (stopped) return;
    const isHidden = hasDocument && document.hidden;
    if (!isHidden && typeof requestAnimationFrame === "function") {
      rafId = requestAnimationFrame(step);
      return;
    }
    if (typeof window !== "undefined") {
      timerId = window.setTimeout(step, hiddenIntervalMs);
    } else {
      timerId = setTimeout(step, hiddenIntervalMs) as unknown as number;
    }
  };

  function step() {
    rafId = null;
    timerId = null;
    if (stopped) return;
    const now = typeof performance !== "undefined" ? performance.now() : Date.now();
    const keepGoing = onFrame(now);
    if (keepGoing && !stopped) {
      scheduleNext();
    } else {
      stop();
    }
  }

  if (hasDocument) {
    onVisibilityChange = () => {
      if (stopped) return;
      clearPending();
      scheduleNext();
    };
    document.addEventListener("visibilitychange", onVisibilityChange);
  }

  scheduleNext();
  return stop;
}
