import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import type { ControlledClock } from "../src/clock.ts";
import { createNodeStructuralValidator } from "../src/node-ajv.ts";
import type { StructuralValidator } from "../src/structural.ts";

const here = path.dirname(fileURLToPath(import.meta.url));
export const REPO_ROOT = path.resolve(here, "../..");

export function resolveTestAjvPath(): string | undefined {
  if (process.env["AJV2020_PATH"]) {
    return process.env["AJV2020_PATH"];
  }
  const sibling = path.resolve(
    REPO_ROOT,
    "../core-zero/node_modules/.pnpm/ajv@8.20.0/node_modules/ajv/dist/2020.js",
  );
  return fs.existsSync(sibling) ? sibling : undefined;
}

export function getTestValidator(): StructuralValidator {
  const ajvPath = resolveTestAjvPath();
  return createNodeStructuralValidator(ajvPath ? { ajvPath } : {});
}

export function listFixtureFiles(relDir: string, suffix = ".json"): string[] {
  const full = path.join(REPO_ROOT, relDir);
  return fs
    .readdirSync(full)
    .filter((name) => name.endsWith(suffix))
    .sort()
    .map((name) => path.join(full, name));
}

export function readFixtureText(filePath: string): string {
  return fs.readFileSync(filePath, "utf8");
}

export function loadJsonCopy(filePath: string): Record<string, unknown> {
  return JSON.parse(readFixtureText(filePath)) as Record<string, unknown>;
}

export async function flushMicrotasks(turns = 12): Promise<void> {
  for (let i = 0; i < turns; i++) {
    await Promise.resolve();
  }
}

export async function runWithControlledClock<T>(clock: ControlledClock, promise: Promise<T>): Promise<T> {
  let settled = false;
  let value!: T;
  let err: unknown;
  let failed = false;
  void promise.then(
    (v) => {
      settled = true;
      value = v;
    },
    (e: unknown) => {
      settled = true;
      err = e;
      failed = true;
    },
  );
  for (let i = 0; i < 64 && !settled; i++) {
    await flushMicrotasks(6);
    if (!settled) {
      clock.runAll();
    }
  }
  if (!settled) {
    throw new Error("ControlledClock timeout esperando conclusao");
  }
  if (failed) {
    throw err;
  }
  return value;
}

export async function waitUntil(predicate: () => boolean, limit = 64): Promise<void> {
  for (let i = 0; i < limit; i++) {
    if (predicate()) {
      return;
    }
    await Promise.resolve();
  }
  throw new Error("timeout aguardando condicao assincrona em teste");
}
