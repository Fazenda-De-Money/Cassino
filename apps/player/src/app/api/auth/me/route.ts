import type { NextRequest } from "next/server";
import { forwardToPam } from "@/lib/server/pam-proxy";

export async function GET(req: NextRequest) {
  return (await forwardToPam(req, "/api/v1/auth/me", { method: "GET" })).response;
}
