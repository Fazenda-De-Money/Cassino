import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

import {
  createStructuralValidator,
  type Ajv2020Constructor,
  type StructuralValidator,
} from "./structural.ts";

export interface NodeValidatorOptions {
  readonly ajvPath?: string;
  readonly contractsDir?: string;
}

function resolveAjvConstructor(explicitPath?: string): Ajv2020Constructor {
  const require = createRequire(import.meta.url);
  const candidate = explicitPath ?? process.env["AJV2020_PATH"];
  if (candidate && candidate.trim().length > 0) {
    const resolved = path.resolve(candidate);
    const mod = require(resolved) as { default?: Ajv2020Constructor } | Ajv2020Constructor;
    return typeof mod === "function" ? mod : (mod.default as Ajv2020Constructor);
  }
  const mod = require("ajv/dist/2020") as { default?: Ajv2020Constructor } | Ajv2020Constructor;
  return typeof mod === "function" ? mod : (mod.default as Ajv2020Constructor);
}

/**
 * Helper exclusivo de Node.js para carregar os schemas congelados e AJV 2020 strict
 * sem acoplar paths locais de máquina dentro do código-fonte.
 */
export function createNodeStructuralValidator(options: NodeValidatorOptions = {}): StructuralValidator {
  const here = path.dirname(fileURLToPath(import.meta.url));
  const packagedSchemas = path.resolve(here, "../schemas");
  const repoContracts = path.resolve(here, "../../contracts");
  const contractsDir = options.contractsDir
    ? path.resolve(options.contractsDir)
    : fs.existsSync(path.join(packagedSchemas, "event-book-v1.schema.json"))
      ? packagedSchemas
      : repoContracts;

  const eventBookSchema = JSON.parse(
    fs.readFileSync(path.join(contractsDir, "event-book-v1.schema.json"), "utf8"),
  ) as Record<string, unknown>;
  const visualOpSchema = JSON.parse(
    fs.readFileSync(path.join(contractsDir, "visual-op-v1.schema.json"), "utf8"),
  ) as Record<string, unknown>;

  const Ajv2020Ctor = resolveAjvConstructor(options.ajvPath);
  return createStructuralValidator(Ajv2020Ctor, eventBookSchema, visualOpSchema);
}
