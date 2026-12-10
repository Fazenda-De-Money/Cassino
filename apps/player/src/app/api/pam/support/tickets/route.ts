import type { NextRequest } from "next/server";
import { forwardAuthenticatedPam, requireAuthenticatedPlayer } from "@/lib/server/auth-session";
import { forwardToPam } from "@/lib/server/pam-proxy";

export async function GET(req: NextRequest) {
  return forwardAuthenticatedPam(req, `/api/v1/pam/support/tickets${req.nextUrl.search}`, "GET");
}

export async function POST(req: NextRequest) {
  const headerKey = req.headers.get("idempotency-key")?.trim();
  if (!headerKey) {
    return forwardAuthenticatedPam(req, "/api/v1/pam/support/tickets", "POST");
  }
  const auth = await requireAuthenticatedPlayer(req);
  if (!auth.ok) return auth.response;
  const raw = await req.text();
  let bodyText = raw;
  try {
    const parsed = raw ? (JSON.parse(raw) as Record<string, unknown>) : {};
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed) && !parsed.idempotencyKey) {
      bodyText = JSON.stringify({ ...parsed, idempotencyKey: headerKey.slice(0, 80) });
    }
  } catch {
    // Pass raw body through so PAM returns canonical 400 validation error
  }
  return (await forwardToPam(req, "/api/v1/pam/support/tickets", { method: "POST", bodyText })).response;
}
