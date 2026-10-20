declare module "node:sqlite" {
  export class StatementSync {
    run(...params: unknown[]): { changes: number; lastInsertRowid: number | bigint };
    get(...params: unknown[]): Record<string, unknown> | undefined;
    all(...params: unknown[]): Record<string, unknown>[];
  }
  export class DatabaseSync {
    constructor(location: string);
    exec(sql: string): void;
    prepare(sql: string): StatementSync;
    close(): void;
  }
}

declare module "node:crypto" {
  export interface Argon2Parameters {
    message: string | Buffer;
    nonce: string | Buffer;
    parallelism: number;
    tagLength: number;
    memory: number;
    passes: number;
    secret?: string | Buffer;
    associatedData?: string | Buffer;
  }
  export function argon2Sync(
    algorithm: "argon2d" | "argon2i" | "argon2id",
    parameters: Argon2Parameters,
  ): Buffer;
}

declare global {
  namespace NodeJS {
    interface Process {
      getBuiltinModule(id: "node:sqlite"): typeof import("node:sqlite");
      getBuiltinModule(id: string): unknown;
    }
  }
}

export {};
