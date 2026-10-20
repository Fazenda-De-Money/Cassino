import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { authorizeRequest, getClientIpHash } from "@/lib/security/guard";
import { createCatalogItem } from "@/lib/services/rewards-service";

const CatalogSchema = z
  .object({
    code: z.string().min(3).max(40).regex(/^[A-Za-z0-9_-]+$/),
    title: z.string().min(3).max(80),
    description: z.string().min(5).max(240),
    category: z.enum(["BADGE", "COSMETIC", "LAB_PERK"]),
    pointsCost: z.number().int().min(10).max(50000),
  })
  .strict();

export async function POST(req: NextRequest) {
  const auth = authorizeRequest(req, { requireAdmin: true, permission: "admin:rewards:write" });
  if (!auth.ok) return auth.response;
  try {
    const body = await parseJsonBody(req, CatalogSchema);
    const item = createCatalogItem(auth.actor, body, getClientIpHash(req));
    return NextResponse.json({ item }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
