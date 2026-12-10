import type { NextRequest } from "next/server";
import { forwardAuthenticatedPam } from "@/lib/server/auth-session";

export async function POST(req: NextRequest) {
  return forwardAuthenticatedPam(req, "/api/v1/pam/notifications/read-all", "POST");
}
