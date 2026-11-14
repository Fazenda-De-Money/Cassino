import type { NextRequest } from "next/server";
import { forwardPlayerOnlyAuthPost } from "@/lib/server/pam-proxy";

export async function POST(req: NextRequest) {
  return forwardPlayerOnlyAuthPost(req, "/api/v1/auth/mfa/verify");
}
