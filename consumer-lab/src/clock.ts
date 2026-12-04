/**
 * Abstração de relógio e rastreamento estrito de timers para impedir timers abandonados.
 * ControlledClock espelha padrões de relógio determinístico (Playwright Clock) sem IO real.
 */

export interface TimerHandle {
  readonly active: boolean;
  cancel(): void;
}

export interface Clock {
  now(): number;
  schedule(delayMs: number, callback: () => void): TimerHandle;
  activeTimerCount(): number;
  dispose(): void;
}

export class SystemClock implements Clock {
  private readonly activeHandles = new Set<{ cancel: () => void }>();

  now(): number {
    return Date.now();
  }

  schedule(delayMs: number, callback: () => void): TimerHandle {
    const normalized = Math.max(0, Math.trunc(delayMs));
    let active = true;
    const entry = {
      cancel: (): void => {
        if (!active) {
          return;
        }
        active = false;
        clearTimeout(id);
        this.activeHandles.delete(entry);
      },
    };
    const id = setTimeout(() => {
      if (!active) {
        return;
      }
      active = false;
      this.activeHandles.delete(entry);
      callback();
    }, normalized);

    this.activeHandles.add(entry);
    return {
      get active(): boolean {
        return active;
      },
      cancel: (): void => entry.cancel(),
    };
  }

  activeTimerCount(): number {
    return this.activeHandles.size;
  }

  dispose(): void {
    for (const entry of [...this.activeHandles]) {
      entry.cancel();
    }
    this.activeHandles.clear();
  }
}

interface ScheduledTask {
  readonly id: number;
  readonly fireAt: number;
  readonly callback: () => void;
  active: boolean;
}

export class ControlledClock implements Clock {
  private currentTimeMs: number;
  private nextId = 1;
  private tasks: ScheduledTask[] = [];

  constructor(initialTimeMs = 0) {
    this.currentTimeMs = Math.max(0, Math.trunc(initialTimeMs));
  }

  now(): number {
    return this.currentTimeMs;
  }

  setTime(timeMs: number): void {
    const next = Math.trunc(timeMs);
    if (next < this.currentTimeMs) {
      throw new Error("ControlledClock nao pode retroceder o relogio");
    }
    this.currentTimeMs = next;
  }

  schedule(delayMs: number, callback: () => void): TimerHandle {
    const delay = Math.max(0, Math.trunc(delayMs));
    const task: ScheduledTask = {
      id: this.nextId++,
      fireAt: this.currentTimeMs + delay,
      callback,
      active: true,
    };
    this.tasks.push(task);
    return {
      get active(): boolean {
        return task.active;
      },
      cancel: (): void => {
        if (!task.active) {
          return;
        }
        task.active = false;
        this.tasks = this.tasks.filter((t) => t.id !== task.id);
      },
    };
  }

  advanceBy(deltaMs: number): number {
    const delta = Math.max(0, Math.trunc(deltaMs));
    const target = this.currentTimeMs + delta;
    let executed = 0;

    while (true) {
      this.tasks.sort((a, b) => (a.fireAt !== b.fireAt ? a.fireAt - b.fireAt : a.id - b.id));
      const next = this.tasks[0];
      if (!next || next.fireAt > target) {
        break;
      }
      this.tasks.shift();
      if (!next.active) {
        continue;
      }
      next.active = false;
      this.currentTimeMs = next.fireAt;
      next.callback();
      executed++;
    }

    this.currentTimeMs = target;
    return executed;
  }

  runAll(maxSteps = 1000): number {
    let executed = 0;
    while (this.tasks.length > 0 && executed < maxSteps) {
      this.tasks.sort((a, b) => (a.fireAt !== b.fireAt ? a.fireAt - b.fireAt : a.id - b.id));
      const next = this.tasks.shift();
      if (!next || !next.active) {
        continue;
      }
      next.active = false;
      if (next.fireAt > this.currentTimeMs) {
        this.currentTimeMs = next.fireAt;
      }
      next.callback();
      executed++;
    }
    return executed;
  }

  activeTimerCount(): number {
    return this.tasks.length;
  }

  dispose(): void {
    for (const t of this.tasks) {
      t.active = false;
    }
    this.tasks = [];
  }
}
