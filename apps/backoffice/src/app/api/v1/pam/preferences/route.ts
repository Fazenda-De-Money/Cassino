import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { authorizeRequest, getClientIpHash } from "@/lib/security/guard";
import { getPlayerPreferences, updatePlayerPreferences } from "@/lib/services/player-preferences-service";

const PreferencesPatchSchema = z
  .object({
    theme: z.enum(["dark", "light"]).optional(),
    locale: z.enum(["pt-BR", "en-US"]).optional(),
    avatarStyle: z.enum(["initials", "emerald", "gold"]).optional(),
    soundEnabled: z.boolean().optional(),
    musicEnabled: z.boolean().optional(),
    sfxEnabled: z.boolean().optional(),
    masterVolume: z.number().min(0).max(1).optional(),
    graphicsQuality: z.enum(["high", "eco"]).optional(),
    reducedMotion: z.boolean().optional(),
    favoriteIds: z.array(z.string().max(64)).max(50).optional(),
    recentGameIds: z.array(z.string().max(64)).max(24).optional(),
    notifySupportReply: z.boolean().optional(),
    notifyTicketStatus: z.boolean().optional(),
    notifySecurity: z.boolean().optional(),
    notifyAccount: z.boolean().optional(),
    notifyInstitutional: z.boolean().optional(),
  })
  .strict();

export async function GET(req: NextRequest) {
  const auth = authorizeRequest(req, { permission: "pam:self:read" });
  if (!auth.ok) return auth.response;
  try {
    return NextResponse.json({ preferences: getPlayerPreferences(auth.actor.id) });
  } catch (err) {
    return handleApiError(err);
  }
}

export async function PATCH(req: NextRequest) {
  const auth = authorizeRequest(req, { permission: "pam:preferences:write" });
  if (!auth.ok) return auth.response;
  try {
    const patch = await parseJsonBody(req, PreferencesPatchSchema);
    const updated = updatePlayerPreferences(auth.actor, patch, getClientIpHash(req));
    return NextResponse.json({ preferences: updated });
  } catch (err) {
    return handleApiError(err);
  }
}
