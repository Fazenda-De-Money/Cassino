import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/db";
import { handleApiError } from "@/lib/http";
import { authorizeCapability } from "@/lib/cms/access";
import { diffVersions } from "@/lib/cms/service";
import { jsonError } from "@/lib/security/guard";

export async function GET(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const auth = authorizeCapability(req, "content.read");
  if (!auth.ok) return auth.response;
  const from = Number(req.nextUrl.searchParams.get("from"));
  const to = Number(req.nextUrl.searchParams.get("to"));
  if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < 1) return jsonError(400, "VALIDATION_ERROR", "Versões inválidas.");
  try {
    const { id } = await context.params;
    return NextResponse.json(diffVersions(getDb(), id, from, to));
  } catch (err) {
    return handleApiError(err);
  }
}
