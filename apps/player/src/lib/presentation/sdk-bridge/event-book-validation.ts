import {
  CANONICAL_OP_COUNT,
  CANONICAL_OP_ORDER,
  ConsumerError,
  ConsumerErrorCode,
  deepFreezeClone,
  failValidation,
  parseRawEventBookJSON,
  scanObjectSecurity,
  validateRawOrParsedEventBook,
  type EventBook,
  type StructuralValidator,
  type ValidationResult,
} from "@core-zero/consumer-lab";
import type { EventBookV1 } from "./contracts";

export interface EventBookValidationResult {
  valid: boolean;
  errors: string[];
  book?: EventBookV1;
}

const ALLOWED_ROOT_KEYS = new Set([
  "schema_version",
  "book_id",
  "synthetic",
  "real_money_enabled",
  "experimental_only",
  "currency",
  "currency_decimals",
  "rounding_policy",
  "model",
  "presentation",
  "authoritative_summary",
  "playback",
  "ops",
]);

/**
 * Validador estrutural 100% browser-safe (zero eval/new Function, compatível com CSP estrita)
 * em conformidade com o contrato StructuralValidator do @core-zero/consumer-lab@0.2.0.
 */
export function createBrowserStructuralValidator(): StructuralValidator {
  return {
    validateStructure(input: unknown): ValidationResult<Readonly<EventBook>> {
      let candidate: unknown;
      if (typeof input === "string" || input instanceof Uint8Array) {
        const parsed = parseRawEventBookJSON(input);
        if (!parsed.ok) return parsed as ValidationResult<Readonly<EventBook>>;
        candidate = parsed.value;
      } else {
        try {
          scanObjectSecurity(input);
          candidate = deepFreezeClone(input);
        } catch (err) {
          if (err instanceof ConsumerError) return { ok: false, error: err };
          return failValidation(ConsumerErrorCode.SCHEMA_VIOLATION, "Payload EventBook inválido.");
        }
      }

      if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
        return failValidation(ConsumerErrorCode.SCHEMA_VIOLATION, "EventBook deve ser um objeto JSON.");
      }

      const rec = candidate as Record<string, unknown>;
      for (const key of Object.keys(rec)) {
        if (!ALLOWED_ROOT_KEYS.has(key)) {
          return failValidation(ConsumerErrorCode.UNKNOWN_FIELD, `Propriedade desconhecida na raiz: ${key}.`, `$.${key}`);
        }
      }

      if (typeof rec.schema_version !== "string" || rec.schema_version !== "event-book-v1") {
        return failValidation(ConsumerErrorCode.INCOMPATIBLE_VERSION, "schema_version deve ser event-book-v1.", "$.schema_version");
      }

      const ops = rec.ops;
      if (!Array.isArray(ops) || ops.length !== CANONICAL_OP_COUNT) {
        return failValidation(ConsumerErrorCode.INCOMPLETE_BOOK, `ops deve conter exatamente ${CANONICAL_OP_COUNT} operações.`, "$.ops");
      }

      for (let i = 0; i < ops.length; i++) {
        const op = ops[i];
        if (!op || typeof op !== "object" || Array.isArray(op)) {
          return failValidation(ConsumerErrorCode.SCHEMA_VIOLATION, `Operação inválida no índice ${i}.`, `$.ops[${i}]`);
        }
        const opRec = op as Record<string, unknown>;
        if (opRec.kind !== CANONICAL_OP_ORDER[i]) {
          return failValidation(ConsumerErrorCode.UNKNOWN_OP, `Op inesperada em seq ${i}: ${String(opRec.kind)}.`, `$.ops[${i}].kind`);
        }
        if (opRec.seq !== i) {
          return failValidation(ConsumerErrorCode.SCHEMA_VIOLATION, `seq divergente em ops[${i}].`, `$.ops[${i}].seq`);
        }
      }

      return { ok: true, value: candidate as Readonly<EventBook> };
    },
  };
}

const SHARED_BROWSER_VALIDATOR = createBrowserStructuralValidator();

export function formatFcredMinor(minor: number): string {
  if (!Number.isSafeInteger(minor) || minor < 0) return "0,00 FCRED";
  const value = BigInt(minor);
  const integer = Number(value / 100n);
  const decimals = (value % 100n).toString().padStart(2, "0");
  return `${integer.toLocaleString("pt-BR")},${decimals} FCRED`;
}

export function validateEventBookV1(raw: unknown): EventBookValidationResult {
  const result = validateRawOrParsedEventBook(raw, SHARED_BROWSER_VALIDATOR);
  if (!result.ok) {
    const messages = result.error.issues.length > 0
      ? result.error.issues.map((i) => i.message)
      : [result.error.message];
    return { valid: false, errors: messages };
  }
  return { valid: true, errors: [], book: result.value as unknown as EventBookV1 };
}
