import crypto from "node:crypto";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export function base32Encode(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = "";
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function base32Decode(input: string): Buffer {
  const clean = input.replace(/=+$/g, "").toUpperCase().replace(/\s+/g, "");
  let bits = 0;
  let value = 0;
  const out: number[] = [];
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) throw new Error("INVALID_BASE32_SECRET");
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      out.push((value >>> (bits - 8)) & 255);
      bits -= 8;
    }
  }
  return Buffer.from(out);
}

export function generateTotpSecret(): string {
  return base32Encode(crypto.randomBytes(20));
}

export function buildOtpAuthUri(secret: string, email: string): string {
  const issuer = encodeURIComponent("IGAMING_CORE_LAB");
  const label = encodeURIComponent(`IGAMING_CORE_LAB:${email}`);
  return `otpauth://totp/${label}?secret=${secret}&issuer=${issuer}&algorithm=SHA1&digits=6&period=30`;
}

export function generateTotpCode(secret: string, timestampMs = Date.now(), stepOffset = 0): string {
  const step = Math.floor(timestampMs / 1000 / 30) + stepOffset;
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(step));
  const key = base32Decode(secret);
  const hmac = crypto.createHmac("sha1", key).update(counter).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(binary % 1_000_000).padStart(6, "0");
}

export function verifyTotpCode(
  secret: string,
  code: string,
  lastUsedStep: number | null,
  timestampMs = Date.now(),
): { valid: boolean; matchedStep: number | null } {
  if (!/^\d{6}$/.test(code)) {
    return { valid: false, matchedStep: null };
  }
  const currentStep = Math.floor(timestampMs / 1000 / 30);
  for (const offset of [-1, 0, 1]) {
    const candidateStep = currentStep + offset;
    if (lastUsedStep !== null && candidateStep <= lastUsedStep) {
      continue;
    }
    const expected = generateTotpCode(secret, timestampMs, offset);
    if (crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(code))) {
      return { valid: true, matchedStep: candidateStep };
    }
  }
  return { valid: false, matchedStep: null };
}
