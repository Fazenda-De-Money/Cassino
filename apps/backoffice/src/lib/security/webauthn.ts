import crypto from "node:crypto";

export class WebAuthnError extends Error {
  readonly code: string;
  constructor(code: string, message: string) {
    super(message);
    this.code = code;
  }
}

type CborKey = string | number;
type CborValue = number | string | Buffer | boolean | null | CborValue[] | Map<CborKey, CborValue>;

function readCborUint(buf: Buffer, addl: number, offset: number): { value: number; next: number } {
  if (addl < 24) return { value: addl, next: offset };
  if (addl === 24 && offset + 1 <= buf.length) return { value: buf.readUInt8(offset), next: offset + 1 };
  if (addl === 25 && offset + 2 <= buf.length) return { value: buf.readUInt16BE(offset), next: offset + 2 };
  if (addl === 26 && offset + 4 <= buf.length) return { value: buf.readUInt32BE(offset), next: offset + 4 };
  if (addl === 27 && offset + 8 <= buf.length) return { value: Number(buf.readBigUInt64BE(offset)), next: offset + 8 };
  throw new WebAuthnError("INVALID_CBOR", "Inteiro CBOR inválido.");
}

export function decodeCborPrefix(buf: Buffer, offset = 0): { value: CborValue; next: number } {
  if (offset >= buf.length) throw new WebAuthnError("INVALID_CBOR", "Buffer CBOR truncado.");
  const initial = buf[offset++];
  const major = initial >> 5;
  const addl = initial & 0x1f;
  const { value: arg, next } = readCborUint(buf, addl, offset);

  if (major === 0) return { value: arg, next };
  if (major === 1) return { value: -1 - arg, next };
  if (major === 2) {
    if (next + arg > buf.length) throw new WebAuthnError("INVALID_CBOR", "Byte string CBOR truncado.");
    return { value: buf.subarray(next, next + arg), next: next + arg };
  }
  if (major === 3) {
    if (next + arg > buf.length) throw new WebAuthnError("INVALID_CBOR", "Texto CBOR truncado.");
    return { value: buf.subarray(next, next + arg).toString("utf8"), next: next + arg };
  }
  if (major === 4) {
    const arr: CborValue[] = [];
    let pos = next;
    for (let i = 0; i < arg; i++) {
      const item = decodeCborPrefix(buf, pos);
      arr.push(item.value);
      pos = item.next;
    }
    return { value: arr, next: pos };
  }
  if (major === 5) {
    const map = new Map<CborKey, CborValue>();
    let pos = next;
    for (let i = 0; i < arg; i++) {
      const k = decodeCborPrefix(buf, pos);
      const v = decodeCborPrefix(buf, k.next);
      if (typeof k.value !== "string" && typeof k.value !== "number") {
        throw new WebAuthnError("INVALID_CBOR", "Chave CBOR não suportada.");
      }
      map.set(k.value, v.value);
      pos = v.next;
    }
    return { value: map, next: pos };
  }
  if (major === 7) {
    if (addl === 20) return { value: false, next };
    if (addl === 21) return { value: true, next };
    if (addl === 22) return { value: null, next };
  }
  throw new WebAuthnError("INVALID_CBOR", `Tipo CBOR não suportado (${major}).`);
}

function coseKeyToJwk(coseBytes: Buffer): { jwk: crypto.JsonWebKey; algorithm: number } {
  const { value } = decodeCborPrefix(coseBytes, 0);
  if (!(value instanceof Map)) throw new WebAuthnError("INVALID_COSE_KEY", "Chave COSE esperada em mapa CBOR.");
  const kty = value.get(1);
  const alg = value.get(3);

  if (kty === 2 && alg === -7 && value.get(-1) === 1) {
    const x = value.get(-2);
    const y = value.get(-3);
    if (!Buffer.isBuffer(x) || !Buffer.isBuffer(y) || x.length !== 32 || y.length !== 32) {
      throw new WebAuthnError("INVALID_COSE_KEY", "Coordenadas EC P-256 inválidas.");
    }
    return {
      algorithm: -7,
      jwk: { kty: "EC", crv: "P-256", x: x.toString("base64url"), y: y.toString("base64url") },
    };
  }
  if (kty === 3 && alg === -257) {
    const n = value.get(-1);
    const e = value.get(-2);
    if (!Buffer.isBuffer(n) || !Buffer.isBuffer(e) || n.length < 256) {
      throw new WebAuthnError("INVALID_COSE_KEY", "Módulo/expoente RSA inválido.");
    }
    return {
      algorithm: -257,
      jwk: { kty: "RSA", n: n.toString("base64url"), e: e.toString("base64url") },
    };
  }
  throw new WebAuthnError("UNSUPPORTED_COSE_ALG", "Algoritmo WebAuthn não suportado (somente ES256/-7 ou RS256/-257).");
}

function verifyClientData(
  clientDataJsonB64: string,
  expectedType: "webauthn.create" | "webauthn.get",
  expectedChallenge: string,
  expectedOrigin: string,
): Buffer {
  const raw = Buffer.from(clientDataJsonB64, "base64url");
  let parsed: { type?: unknown; challenge?: unknown; origin?: unknown };
  try {
    parsed = JSON.parse(raw.toString("utf8")) as { type?: unknown; challenge?: unknown; origin?: unknown };
  } catch {
    throw new WebAuthnError("INVALID_CLIENT_DATA", "clientDataJSON malformado.");
  }
  if (parsed.type !== expectedType) throw new WebAuthnError("TYPE_MISMATCH", "Tipo WebAuthn incompatível.");
  if (parsed.challenge !== expectedChallenge) throw new WebAuthnError("CHALLENGE_MISMATCH", "Challenge WebAuthn inválido.");
  if (parsed.origin !== expectedOrigin) throw new WebAuthnError("ORIGIN_MISMATCH", "Origin WebAuthn não autorizado.");
  return crypto.createHash("sha256").update(raw).digest();
}

function assertAuthDataBase(authData: Buffer, expectedRpId: string, requireAttestedData: boolean) {
  if (authData.length < 37) throw new WebAuthnError("INVALID_AUTH_DATA", "authenticatorData curto.");
  const rpIdHash = authData.subarray(0, 32);
  const expectedRpHash = crypto.createHash("sha256").update(expectedRpId, "utf8").digest();
  if (!crypto.timingSafeEqual(rpIdHash, expectedRpHash)) {
    throw new WebAuthnError("RP_ID_MISMATCH", "rpIdHash não corresponde ao domínio administrativo.");
  }
  const flags = authData[32];
  const userPresent = Boolean(flags & 0x01);
  const userVerified = Boolean(flags & 0x04);
  const attestedData = Boolean(flags & 0x40);
  if (!userPresent || !userVerified) {
    throw new WebAuthnError("USER_VERIFICATION_REQUIRED", "Presença e verificação do operador (UP/UV) são obrigatórias.");
  }
  if (requireAttestedData && !attestedData) {
    throw new WebAuthnError("ATTESTED_CREDENTIAL_MISSING", "Credencial atestada ausente no registro.");
  }
  const signCount = authData.readUInt32BE(33);
  return { signCount };
}

export function verifyWebAuthnRegistration(params: {
  clientDataJSON: string;
  attestationObject: string;
  expectedChallenge: string;
  expectedOrigin: string;
  expectedRpId: string;
}): { credentialId: string; publicKeyJwk: crypto.JsonWebKey; algorithm: number; signCount: number } {
  verifyClientData(params.clientDataJSON, "webauthn.create", params.expectedChallenge, params.expectedOrigin);
  const attBuf = Buffer.from(params.attestationObject, "base64url");
  const { value: attMap } = decodeCborPrefix(attBuf, 0);
  if (!(attMap instanceof Map)) throw new WebAuthnError("INVALID_ATTESTATION", "attestationObject inválido.");
  const authData = attMap.get("authData");
  if (!Buffer.isBuffer(authData) || authData.length < 55) {
    throw new WebAuthnError("INVALID_AUTH_DATA", "authData ausente no attestationObject.");
  }
  const { signCount } = assertAuthDataBase(authData, params.expectedRpId, true);
  const credIdLen = authData.readUInt16BE(53);
  const credEnd = 55 + credIdLen;
  if (credIdLen === 0 || credEnd >= authData.length) {
    throw new WebAuthnError("INVALID_AUTH_DATA", "credentialId inválido no authData.");
  }
  const credentialId = authData.subarray(55, credEnd).toString("base64url");
  const { jwk, algorithm } = coseKeyToJwk(authData.subarray(credEnd));
  return { credentialId, publicKeyJwk: jwk, algorithm, signCount };
}

export function verifyWebAuthnAssertion(params: {
  clientDataJSON: string;
  authenticatorData: string;
  signature: string;
  expectedChallenge: string;
  expectedOrigin: string;
  expectedRpId: string;
  storedPublicKeyJwk: crypto.JsonWebKey;
  previousSignCount: number;
}): { newSignCount: number } {
  const clientDataHash = verifyClientData(
    params.clientDataJSON,
    "webauthn.get",
    params.expectedChallenge,
    params.expectedOrigin,
  );
  const authData = Buffer.from(params.authenticatorData, "base64url");
  const { signCount } = assertAuthDataBase(authData, params.expectedRpId, false);

  if (params.previousSignCount > 0 && signCount <= params.previousSignCount) {
    throw new WebAuthnError("SIGN_COUNT_REGRESSION", "Contador WebAuthn regressivo detectado (possível clonagem).");
  }

  const publicKey = crypto.createPublicKey({ key: params.storedPublicKeyJwk as crypto.JsonWebKey, format: "jwk" });
  const signedBytes = Buffer.concat([authData, clientDataHash]);
  const signature = Buffer.from(params.signature, "base64url");
  const ok = crypto.verify("sha256", signedBytes, publicKey, signature);
  if (!ok) {
    throw new WebAuthnError("INVALID_ASSERTION_SIGNATURE", "Assinatura WebAuthn inválida.");
  }
  return { newSignCount: signCount };
}
