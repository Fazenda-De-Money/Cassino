/**
 * Harness clean-room de Property-Based Testing determinístico (exclusivo de tests/).
 * Utiliza PRNG Mulberry32 com seed fixa para total reprodutibilidade offline.
 */

export class DeterministicRNG {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  nextUint32(): number {
    this.state = (this.state + 0x6d2b79f5) | 0;
    let t = Math.imul(this.state ^ (this.state >>> 15), 1 | this.state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (t ^ (t >>> 14)) >>> 0;
  }

  int(minInclusive: number, maxInclusive: number): number {
    const span = maxInclusive - minInclusive + 1;
    return minInclusive + (this.nextUint32() % span);
  }

  pick<T>(items: readonly T[]): T {
    if (items.length === 0) {
      throw new Error("DeterministicRNG.pick requer array nao vazio");
    }
    return items[this.int(0, items.length - 1)]!;
  }

  bool(): boolean {
    return (this.nextUint32() & 1) === 1;
  }
}

export interface PropertyOptions<T> {
  readonly name: string;
  readonly seed: number;
  readonly runs: number;
  readonly generate: (rng: DeterministicRNG, index: number) => T;
  readonly shrink?: (sample: T) => readonly T[];
  readonly check: (sample: T) => Promise<void> | void;
}

export async function assertProperty<T>(opts: PropertyOptions<T>): Promise<void> {
  const rng = new DeterministicRNG(opts.seed);
  for (let i = 0; i < opts.runs; i++) {
    const sample = opts.generate(rng, i);
    try {
      await opts.check(sample);
    } catch (err) {
      let minimal = sample;
      if (opts.shrink) {
        for (const candidate of opts.shrink(sample)) {
          try {
            await opts.check(candidate);
          } catch {
            minimal = candidate;
            break;
          }
        }
      }
      const msg = err instanceof Error ? err.message : String(err);
      throw new Error(
        `Propriedade "${opts.name}" falhou na iteracao ${i} (seed=${opts.seed}, minimal=${JSON.stringify(minimal)}): ${msg}`,
      );
    }
  }
}
