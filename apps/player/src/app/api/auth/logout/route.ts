import type { NextRequest } from "next/server";
import { clearPlayerSessionCookies, forwardToPam } from "@/lib/server/pam-proxy";

export async function POST(req: NextRequest) {
  const result = await forwardToPam(req, "/api/v1/auth/logout", { method: "POST" });
  clearPlayerSessionCookies(result.response, req);
  return result.response;
}
