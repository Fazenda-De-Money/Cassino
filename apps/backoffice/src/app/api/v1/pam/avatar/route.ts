import { NextRequest, NextResponse } from "next/server";
import { handleApiError } from "@/lib/http";
import { authorizeRequest, getClientIpHash } from "@/lib/security/guard";
import {
  getPlayerAvatarMeta,
  readPlayerAvatarBinary,
  removePlayerAvatar,
  savePlayerAvatar,
} from "@/lib/services/player-avatar-service";
import { extractUploadPayload } from "@/lib/support/upload-parse";

export async function GET(req: NextRequest) {
  const auth = authorizeRequest(req, { permission: "pam:self:read" });
  if (!auth.ok) return auth.response;
  try {
    if (req.nextUrl.searchParams.get("format") === "meta") {
      return NextResponse.json({ avatar: getPlayerAvatarMeta(auth.actor.id) });
    }
    const avatar = readPlayerAvatarBinary(auth.actor.id);
    return new NextResponse(new Uint8Array(avatar.buffer), {
      status: 200,
      headers: {
        "Content-Type": avatar.mimeType,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "private, max-age=0, must-revalidate",
        ETag: `"avatar-v${avatar.version}"`,
      },
    });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PUT(req: NextRequest) {
  const auth = authorizeRequest(req, { permission: "pam:preferences:write" });
  if (!auth.ok) return auth.response;
  try {
    const payload = await extractUploadPayload(req);
    const avatar = savePlayerAvatar({
      actor: auth.actor,
      buffer: payload.buffer,
      declaredMime: payload.declaredMime,
      width: payload.width,
      height: payload.height,
      ipHash: getClientIpHash(req),
    });
    return NextResponse.json({ avatar });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function DELETE(req: NextRequest) {
  const auth = authorizeRequest(req, { permission: "pam:preferences:write" });
  if (!auth.ok) return auth.response;
  try {
    return NextResponse.json({ avatar: removePlayerAvatar(auth.actor, getClientIpHash(req)) });
  } catch (err) {
    return handleApiError(err);
  }
}
