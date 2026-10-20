import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { handleApiError, parseJsonBody } from "@/lib/http";
import { authorizeRequest, getClientIpHash } from "@/lib/security/guard";
import { createVersionedRule } from "@/lib/services/rewards-service";

const RuleSchema = z
  .object({
    ruleCode: z.string().min(3).max(40).regex(/^[A-Za-z0-9_-]+$/),
    title: z.string().min(3).max(100),
    pointsAmount: z.number().int().min(10).max(5000),
    maxGrantsPerUser: z.number().int().min(1).max(20),
    maxTotalGrants: z.number().int().min(1).max(10000),
    expirationDays: z.number().int().min(1).max(365),
    eligibility: z
      .object({
        requireKycVerified: z.boolean(),
        minAccountAgeDays: z.number().int().min(0).max(365),
        excludeSelfExcluded: z.literal(true),
        maxRiskTier: z.enum(["LOW", "MEDIUM"]),
      })
      .strict(),
  })
  .strict();

export async function POST(req: NextRequest) {
  const auth = authorizeRequest(req, { requireAdmin: true, permission: "admin:rewards:write" });
  if (!auth.ok) return auth.response;
  try {
    const body = await parseJsonBody(req, RuleSchema);
    const rule = createVersionedRule(auth.actor, body, getClientIpHash(req));
    return NextResponse.json({ rule }, { status: 201 });
  } catch (err) {
    return handleApiError(err);
  }
}
