const SENSITIVE_KEY_PATTERN =
  /^(password|password_?hash|password_?salt|secret|new_?secret|token|access_?token|refresh_?token|authorization|cookie|set-cookie|signature|x-corezero-signature|x-admin-stepup|api_?key|session_?pepper|private_?key|server_?seed)$/i;

const SENSITIVE_VALUE_PATTERNS: RegExp[] = [
  /sim_only_[a-zA-Z0-9_-]+/g,
  /Bearer\s+[A-Za-z0-9._-]+/gi,
  /v1=[0-9a-fA-F]{32,}/g,
  /sig=[0-9a-fA-F]{32,}/g
];

export type LogLevel = 'debug' | 'info' | 'warn' | 'error';

export function redactString(input: string): string {
  let out = input;
  for (const pattern of SENSITIVE_VALUE_PATTERNS) {
    out = out.replace(pattern, '[REDACTED]');
  }
  return out;
}

export function redactSensitive(value: unknown, depth = 0): unknown {
  if (depth > 8) {
    return '[MAX_DEPTH]';
  }
  if (value === null || value === undefined) {
    return value;
  }
  if (typeof value === 'string') {
    return redactString(value);
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactSensitive(item, depth + 1));
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(k)) {
        out[k] = '[REDACTED]';
      } else {
        out[k] = redactSensitive(v, depth + 1);
      }
    }
    return out;
  }
  return String(value);
}

export interface LogRecord {
  timestamp: string;
  level: LogLevel;
  event: string;
  [key: string]: unknown;
}

export class StructuredLogger {
  private readonly sink: (line: string) => void;
  private readonly minLevel: LogLevel;
  private readonly levelRank: Record<LogLevel, number> = {
    debug: 10,
    info: 20,
    warn: 30,
    error: 40
  };

  constructor(options?: { level?: LogLevel; sink?: (line: string) => void }) {
    this.minLevel = options?.level ?? 'info';
    this.sink =
      options?.sink ??
      ((line: string) => {
        process.stdout.write(`${line}\n`);
      });
  }

  emit(level: LogLevel, event: string, fields: Record<string, unknown> = {}): LogRecord | null {
    if (this.levelRank[level] < this.levelRank[this.minLevel]) {
      return null;
    }
    const sanitized = redactSensitive(fields) as Record<string, unknown>;
    const record: LogRecord = {
      timestamp: new Date().toISOString(),
      level,
      event,
      ...sanitized
    };
    this.sink(JSON.stringify(record));
    return record;
  }

  info(event: string, fields: Record<string, unknown> = {}): LogRecord | null {
    return this.emit('info', event, fields);
  }

  warn(event: string, fields: Record<string, unknown> = {}): LogRecord | null {
    return this.emit('warn', event, fields);
  }

  error(event: string, fields: Record<string, unknown> = {}): LogRecord | null {
    return this.emit('error', event, fields);
  }
}
