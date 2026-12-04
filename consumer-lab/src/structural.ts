import {
  CANONICAL_OP_COUNT,
  CANONICAL_OP_ORDER,
  SCHEMA_VERSION,
} from "./constants.ts";
import {
  ConsumerError,
  ConsumerErrorCode,
  deepFreezeClone,
  failValidation,
} from "./errors.ts";
import type { ValidationIssue, ValidationResult } from "./errors.ts";
import { parseRawEventBookJSON, scanObjectSecurity } from "./parser.ts";
import type { EventBook } from "./types.ts";

export interface AjvErrorObject {
  readonly keyword?: string;
  readonly instancePath?: string;
  readonly schemaPath?: string;
  readonly params?: Record<string, unknown>;
  readonly message?: string;
}

export interface AjvValidateFunction {
  (data: unknown): boolean;
  errors?: readonly AjvErrorObject[] | null;
}

export interface Ajv2020Like {
  addSchema(schema: Record<string, unknown>): unknown;
  compile(schema: Record<string, unknown>): AjvValidateFunction;
}

export type Ajv2020Constructor = new (options: {
  strict: boolean;
  allErrors: boolean;
}) => Ajv2020Like;

export interface StructuralValidator {
  validateStructure(input: unknown): ValidationResult<Readonly<EventBook>>;
}

function classifyAjvErrors(errors: readonly AjvErrorObject[] | null | undefined, data: unknown): ValidationIssue[] {
  if (!errors || errors.length === 0) {
    return [{ code: ConsumerErrorCode.SCHEMA_VIOLATION, path: "$", message: "schema EventBook v1 invalido" }];
  }
  const issues: ValidationIssue[] = [];
  for (const err of errors) {
    const path = err.instancePath && err.instancePath.length > 0 ? `$${err.instancePath}` : "$";
    const msg = err.message ?? "violacao de schema";
    let code: ConsumerErrorCode = ConsumerErrorCode.SCHEMA_VIOLATION;

    if (err.keyword === "additionalProperties" || err.keyword === "propertyNames") {
      code = ConsumerErrorCode.UNKNOWN_FIELD;
    } else if (err.keyword === "maximum" || err.keyword === "minimum" || err.keyword === "type" && msg.includes("integer")) {
      code = ConsumerErrorCode.NUMERIC_SAFETY;
    } else if (path === "$/schema_version" || path.startsWith("$/model/math_version") || path.startsWith("$/model/model_version_tag") || path.startsWith("$/model/presentation_version")) {
      code = ConsumerErrorCode.INCOMPATIBLE_VERSION;
    } else if (path === "$/ops" && err.keyword === "minItems") {
      code = ConsumerErrorCode.INCOMPLETE_BOOK;
    } else if (path.startsWith("$/ops") && err.keyword === "oneOf") {
      code = ConsumerErrorCode.UNKNOWN_OP;
    }
    issues.push({ code, path, message: msg });
  }

  // Refinar classificação se schema_version estiver claramente divergente ou ops incompleto
  if (data && typeof data === "object" && !Array.isArray(data)) {
    const rec = data as Record<string, unknown>;
    if (rec["schema_version"] !== undefined && rec["schema_version"] !== SCHEMA_VERSION) {
      issues.unshift({
        code: ConsumerErrorCode.INCOMPATIBLE_VERSION,
        path: "$.schema_version",
        message: `schema_version incompativel: ${String(rec["schema_version"])}`,
      });
    }
    const ops = rec["ops"];
    if (Array.isArray(ops)) {
      if (ops.length < CANONICAL_OP_COUNT) {
        issues.unshift({
          code: ConsumerErrorCode.INCOMPLETE_BOOK,
          path: "$.ops",
          message: `EventBook incompleto: esperado ${CANONICAL_OP_COUNT} ops, recebido ${ops.length}`,
        });
      }
      for (let i = 0; i < ops.length; i++) {
        const op = ops[i];
        if (op && typeof op === "object" && !Array.isArray(op)) {
          const kind = (op as Record<string, unknown>)["kind"];
          if (typeof kind === "string" && !(CANONICAL_OP_ORDER as readonly string[]).includes(kind)) {
            issues.unshift({
              code: ConsumerErrorCode.UNKNOWN_OP,
              path: `$.ops[${i}].kind`,
              message: `VisualOp desconhecida: ${kind}`,
            });
          }
        }
      }
    }
  }
  return issues;
}

/**
 * Cria validador estrutural Camada A usando AJV Draft 2020-12 em modo strict,
 * combinando scanner de segurança para strings/bytes e objetos em memória.
 */
export function createStructuralValidator(
  Ajv2020Ctor: Ajv2020Constructor,
  eventBookSchema: Record<string, unknown>,
  visualOpSchema: Record<string, unknown>,
): StructuralValidator {
  const ajv = new Ajv2020Ctor({ strict: true, allErrors: true });
  ajv.addSchema(visualOpSchema);
  const validate = ajv.compile(eventBookSchema);

  return {
    validateStructure(input: unknown): ValidationResult<Readonly<EventBook>> {
      let candidate: unknown;
      if (typeof input === "string" || input instanceof Uint8Array) {
        const parsed = parseRawEventBookJSON(input);
        if (!parsed.ok) {
          return parsed as ValidationResult<Readonly<EventBook>>;
        }
        candidate = parsed.value;
      } else {
        try {
          scanObjectSecurity(input);
          candidate = deepFreezeClone(input);
        } catch (err) {
          if (err instanceof ConsumerError) {
            return { ok: false, error: err };
          }
          return failValidation(ConsumerErrorCode.SCHEMA_VIOLATION, "objeto de entrada invalido");
        }
      }

      if (!validate(candidate)) {
        const issues = classifyAjvErrors(validate.errors, candidate);
        const primary = issues[0]!;
        return failValidation(primary.code, primary.message, primary.path, issues);
      }

      return { ok: true, value: candidate as Readonly<EventBook> };
    },
  };
}
