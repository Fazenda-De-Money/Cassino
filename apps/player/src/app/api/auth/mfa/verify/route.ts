import type { NextRequest } from "next/server";
import { forwardToPam } from "@/lib/server/pam-proxy";

export async function POST(req: NextRequest) {
  return (await forwardToPam(req, "/api/v1/auth/mfa/verify", { method: "POST" })).response;
}
