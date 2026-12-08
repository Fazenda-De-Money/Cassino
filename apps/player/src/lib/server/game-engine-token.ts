import "server-only";

import { createHmac, randomUUID } from "node:crypto";

/**
 * Ponte de laboratório até o PAM emitir o token do Game Engine (contrato 06B ainda não implementado).
 * O BFF só assina depois de validar a sessão do jogador no PAM, sempre com `role=player`, `sub` = id do
 * jogador autenticado e validade curta; o Game Engine continua conferindo dono, audience e scopes.
 */
export const GAME_ENGINE_AUDIENCE = "core-zero-game-engine";
export const GAME_ENGINE_DEFAULT_ISSUER = "core-zero-pam";
export const GAME_ENGINE_TOKEN_TTL_SECONDS = 60;
const MIN_SECRET_BYTES = 32;
const SUBJECT_PATTERN = /^[A-Za-z0-9._:-]{1,64}$/;

export type GameEngineScope = "game:session:write" | "game:round:play" | "game:round:read";

export interface GameEngineTokenSigner {
  readonly issuer: string;
  sign(subject: string, scopes: readonly GameEngineScope[], nowMs?: number): string;
}

function base64Url(input: Buffer | string): string {
  return Buffer.from(input).toString("base64url");
}

export function resolveGameEngineTokenSigner(
  env: Record<string, string | undefined> = process.env,
): { ok: true; signer: GameEngineTokenSigner } | { ok: false; error: string } {
  const secret = env.GAME_ENGINE_TOKEN_SECRET ?? "";
  if (Buffer.byteLength(secret, "utf8") < MIN_SECRET_BYTES) {
    return { ok: false, error: "GAME_ENGINE_TOKEN_SECRET ausente ou com menos de 32 bytes." };
  }
  const issuer = (env.GAME_ENGINE_TOKEN_ISSUER ?? "").trim() || GAME_ENGINE_DEFAULT_ISSUER;

  return {
    ok: true,
    signer: {
      issuer,
      sign(subject, scopes, nowMs = Date.now()) {
        if (!SUBJECT_PATTERN.test(subject)) {
          throw new Error("Identificador de jogador incompatível com o Game Engine.");
        }
        const iat = Math.floor(nowMs / 1000);
        const header = base64Url(JSON.stringify({ alg: "HS256", typ: "JWT" }));
        const payload = base64Url(
          JSON.stringify({
            iss: issuer,
            sub: subject,
            aud: GAME_ENGINE_AUDIENCE,
            role: "player",
            scopes: [...scopes],
            jti: randomUUID(),
            iat,
            nbf: iat,
            exp: iat + GAME_ENGINE_TOKEN_TTL_SECONDS,
          }),
        );
        const signature = createHmac("sha256", secret).update(`${header}.${payload}`).digest("base64url");
        return `${header}.${payload}.${signature}`;
      },
    },
  };
}
