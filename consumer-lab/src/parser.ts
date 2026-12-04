import {
  FORBIDDEN_JSON_KEYS,
  MAX_EVENT_BOOK_BYTES,
  MAX_JSON_DEPTH,
  MAX_JS_SAFE_INT,
} from "./constants.ts";
import {
  ConsumerError,
  ConsumerErrorCode,
  deepFreezeClone,
  failValidation,
} from "./errors.ts";
import type { ValidationResult } from "./errors.ts";

const MAX_SAFE_BIGINT = BigInt(MAX_JS_SAFE_INT);
const TEXT_ENCODER = new TextEncoder();
const TEXT_DECODER = new TextDecoder("utf-8", { fatal: true });

class StrictJSONScanner {
  private readonly src: string;
  private pos = 0;

  constructor(src: string) {
    this.src = src;
  }

  scanRoot(): void {
    this.skipWs();
    if (this.pos >= this.src.length) {
      throw new ConsumerError(ConsumerErrorCode.SCHEMA_VIOLATION, "payload JSON vazio");
    }
    if (this.src[this.pos] !== "{") {
      throw new ConsumerError(ConsumerErrorCode.SCHEMA_VIOLATION, "EventBook raiz deve ser objeto JSON");
    }
    this.scanValue(0);
    this.skipWs();
    if (this.pos !== this.src.length) {
      throw new ConsumerError(ConsumerErrorCode.SCHEMA_VIOLATION, "tokens JSON extras apos o objeto raiz");
    }
  }

  private skipWs(): void {
    while (this.pos < this.src.length) {
      const ch = this.src.charCodeAt(this.pos);
      if (ch === 0x20 || ch === 0x09 || ch === 0x0a || ch === 0x0d) {
        this.pos++;
      } else {
        break;
      }
    }
  }

  private scanValue(depth: number): void {
    if (depth > MAX_JSON_DEPTH) {
      throw new ConsumerError(
        ConsumerErrorCode.SCHEMA_VIOLATION,
        `profundidade JSON excede limite ${MAX_JSON_DEPTH}`,
      );
    }
    this.skipWs();
    if (this.pos >= this.src.length) {
      throw new ConsumerError(ConsumerErrorCode.SCHEMA_VIOLATION, "valor JSON inesperado (EOF)");
    }
    const ch = this.src[this.pos];
    if (ch === "{") {
      this.scanObject(depth);
    } else if (ch === "[") {
      this.scanArray(depth);
    } else if (ch === '"') {
      this.scanString();
    } else if (ch === "t" || ch === "f") {
      this.scanBoolean();
    } else if (ch === "n") {
      this.scanNull();
    } else if (ch === "-" || (ch !== undefined && ch >= "0" && ch <= "9")) {
      this.scanNumber();
    } else {
      throw new ConsumerError(ConsumerErrorCode.SCHEMA_VIOLATION, `caractere JSON invalido na posicao ${this.pos}`);
    }
  }

  private scanObject(depth: number): void {
    this.pos++; // '{'
    this.skipWs();
    if (this.src[this.pos] === "}") {
      this.pos++;
      return;
    }
    const seen = new Set<string>();
    while (true) {
      this.skipWs();
      if (this.src[this.pos] !== '"') {
        throw new ConsumerError(ConsumerErrorCode.SCHEMA_VIOLATION, "chave JSON deve ser string");
      }
      const key = this.scanString();
      if (seen.has(key)) {
        throw new ConsumerError(ConsumerErrorCode.DUPLICATE_KEY, `chave JSON duplicada: ${key}`);
      }
      seen.add(key);
      if (FORBIDDEN_JSON_KEYS.has(key.trim().toLowerCase())) {
        throw new ConsumerError(ConsumerErrorCode.SECRET_LEAK, `chave proibida detectada: ${key}`);
      }
      this.skipWs();
      if (this.src[this.pos] !== ":") {
        throw new ConsumerError(ConsumerErrorCode.SCHEMA_VIOLATION, "esperado ':' apos chave JSON");
      }
      this.pos++;
      this.scanValue(depth + 1);
      this.skipWs();
      const next = this.src[this.pos];
      if (next === ",") {
        this.pos++;
        continue;
      }
      if (next === "}") {
        this.pos++;
        return;
      }
      throw new ConsumerError(ConsumerErrorCode.SCHEMA_VIOLATION, "objeto JSON nao fechado corretamente");
    }
  }

  private scanArray(depth: number): void {
    this.pos++; // '['
    this.skipWs();
    if (this.src[this.pos] === "]") {
      this.pos++;
      return;
    }
    while (true) {
      this.scanValue(depth + 1);
      this.skipWs();
      const next = this.src[this.pos];
      if (next === ",") {
        this.pos++;
        continue;
      }
      if (next === "]") {
        this.pos++;
        return;
      }
      throw new ConsumerError(ConsumerErrorCode.SCHEMA_VIOLATION, "array JSON nao fechado corretamente");
    }
  }

  private scanString(): string {
    const start = this.pos;
    this.pos++; // '"'
    while (this.pos < this.src.length) {
      const code = this.src.charCodeAt(this.pos);
      if (code < 0x20) {
        throw new ConsumerError(ConsumerErrorCode.SCHEMA_VIOLATION, "caractere de controle nao escapado em string");
      }
      if (code === 0x5c) {
        this.pos += 2; // escape
        continue;
      }
      if (code === 0x22) {
        this.pos++;
        const slice = this.src.slice(start, this.pos);
        try {
          return JSON.parse(slice) as string;
        } catch {
          throw new ConsumerError(ConsumerErrorCode.SCHEMA_VIOLATION, "string JSON malformada");
        }
      }
      this.pos++;
    }
    throw new ConsumerError(ConsumerErrorCode.SCHEMA_VIOLATION, "string JSON nao terminada");
  }

  private scanBoolean(): void {
    if (this.src.startsWith("true", this.pos)) {
      this.pos += 4;
      return;
    }
    if (this.src.startsWith("false", this.pos)) {
      this.pos += 5;
      return;
    }
    throw new ConsumerError(ConsumerErrorCode.SCHEMA_VIOLATION, "literal booleano invalido");
  }

  private scanNull(): void {
    if (this.src.startsWith("null", this.pos)) {
      throw new ConsumerError(ConsumerErrorCode.SCHEMA_VIOLATION, "literal null nao permitido no EventBook v1");
    }
    throw new ConsumerError(ConsumerErrorCode.SCHEMA_VIOLATION, "token JSON invalido");
  }

  private scanNumber(): void {
    const start = this.pos;
    while (this.pos < this.src.length) {
      const ch = this.src[this.pos];
      if (ch !== undefined && /[0-9eE.+\-]/.test(ch)) {
        this.pos++;
      } else {
        break;
      }
    }
    const rawNum = this.src.slice(start, this.pos);
    if (!/^(0|[1-9][0-9]*)$/.test(rawNum)) {
      throw new ConsumerError(
        ConsumerErrorCode.NUMERIC_SAFETY,
        `numero JSON nao permitido (float/negativo/zero a esquerda): ${rawNum}`,
      );
    }
    const big = BigInt(rawNum);
    if (big < 0n || big > MAX_SAFE_BIGINT) {
      throw new ConsumerError(
        ConsumerErrorCode.NUMERIC_SAFETY,
        `inteiro ${rawNum} excede Number.MAX_SAFE_INTEGER (${MAX_JS_SAFE_INT})`,
      );
    }
  }
}

export function parseRawEventBookJSON(raw: string | Uint8Array): ValidationResult<unknown> {
  let text: string;
  if (typeof raw === "string") {
    if (TEXT_ENCODER.encode(raw).byteLength > MAX_EVENT_BOOK_BYTES) {
      return failValidation(ConsumerErrorCode.SCHEMA_VIOLATION, `payload excede ${MAX_EVENT_BOOK_BYTES} bytes`);
    }
    text = raw;
  } else if (raw instanceof Uint8Array) {
    if (raw.byteLength > MAX_EVENT_BOOK_BYTES) {
      return failValidation(ConsumerErrorCode.SCHEMA_VIOLATION, `payload excede ${MAX_EVENT_BOOK_BYTES} bytes`);
    }
    try {
      text = TEXT_DECODER.decode(raw);
    } catch {
      return failValidation(ConsumerErrorCode.SCHEMA_VIOLATION, "UTF-8 invalido no payload");
    }
  } else {
    return failValidation(ConsumerErrorCode.SCHEMA_VIOLATION, "entrada bruta deve ser string ou Uint8Array");
  }

  if (text.trim().length === 0) {
    return failValidation(ConsumerErrorCode.SCHEMA_VIOLATION, "payload JSON vazio");
  }

  try {
    new StrictJSONScanner(text).scanRoot();
    const parsed: unknown = JSON.parse(text);
    const frozen = deepFreezeClone(parsed);
    return { ok: true, value: frozen };
  } catch (err) {
    if (err instanceof ConsumerError) {
      return { ok: false, error: err };
    }
    return failValidation(ConsumerErrorCode.SCHEMA_VIOLATION, err instanceof Error ? err.message : "JSON invalido");
  }
}

export function scanObjectSecurity(value: unknown, depth = 0, path = "$"): void {
  if (depth > MAX_JSON_DEPTH) {
    throw new ConsumerError(ConsumerErrorCode.SCHEMA_VIOLATION, `profundidade excede ${MAX_JSON_DEPTH}`, [
      { code: ConsumerErrorCode.SCHEMA_VIOLATION, path, message: `profundidade excede ${MAX_JSON_DEPTH}` },
    ]);
  }
  if (value === null || value === undefined) {
    throw new ConsumerError(ConsumerErrorCode.SCHEMA_VIOLATION, `valor nulo nao permitido em ${path}`, [
      { code: ConsumerErrorCode.SCHEMA_VIOLATION, path, message: "null/undefined nao permitido" },
    ]);
  }
  if (typeof value === "number") {
    if (!Number.isSafeInteger(value) || value < 0) {
      throw new ConsumerError(
        ConsumerErrorCode.NUMERIC_SAFETY,
        `numero inseguro/nao inteiro em ${path}: ${String(value)}`,
        [{ code: ConsumerErrorCode.NUMERIC_SAFETY, path, message: "fora do intervalo inteiro seguro [0, MAX_SAFE_INTEGER]" }],
      );
    }
    return;
  }
  if (typeof value !== "object") {
    return;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i++) {
      scanObjectSecurity(value[i], depth + 1, `${path}[${i}]`);
    }
    return;
  }
  for (const key of Object.keys(value)) {
    if (FORBIDDEN_JSON_KEYS.has(key.trim().toLowerCase())) {
      throw new ConsumerError(ConsumerErrorCode.SECRET_LEAK, `chave proibida em ${path}.${key}`, [
        { code: ConsumerErrorCode.SECRET_LEAK, path: `${path}.${key}`, message: `chave proibida: ${key}` },
      ]);
    }
    scanObjectSecurity((value as Record<string, unknown>)[key], depth + 1, `${path}.${key}`);
  }
}
