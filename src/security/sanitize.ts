const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function containsPrototypePollutionKey(rawJson: string): boolean {
  return /"(?:__proto__|constructor|prototype)"\s*:/.test(rawJson);
}

export function hasUnsafeObjectKeys(value: unknown, depth = 0): boolean {
  if (depth > 12 || value === null || typeof value !== 'object') {
    return false;
  }
  if (Array.isArray(value)) {
    return value.some((item) => hasUnsafeObjectKeys(item, depth + 1));
  }
  for (const key of Object.keys(value as Record<string, unknown>)) {
    if (FORBIDDEN_KEYS.has(key)) {
      return true;
    }
    if (hasUnsafeObjectKeys((value as Record<string, unknown>)[key], depth + 1)) {
      return true;
    }
  }
  return false;
}
