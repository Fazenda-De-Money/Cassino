import type { NextRequest } from "next/server";
import { forwardAuthenticatedPam } from "@/lib/server/auth-session";

export async function GET(req: NextRequest) {
  return forwardAuthenticatedPam(req, "/api/v1/pam/preferences", "GET");
}

export async function PATCH(req: NextRequest) {
  return forwardAuthenticatedPam(req, "/api/v1/pam/preferences", "PATCH");
}
