import type { NextRequest } from "next/server";
import { forwardAuthenticatedPam } from "@/lib/server/auth-session";
import { handleAvatarUploadBff, proxyBinaryFromPam } from "@/lib/server/player-services-proxy";

export async function GET(req: NextRequest) {
  if (req.nextUrl.searchParams.get("format") === "meta") {
    return forwardAuthenticatedPam(req, "/api/v1/pam/avatar?format=meta", "GET");
  }
  return proxyBinaryFromPam(req, "/api/v1/pam/avatar");
}

export async function PUT(req: NextRequest) {
  return handleAvatarUploadBff(req);
}

export async function DELETE(req: NextRequest) {
  return forwardAuthenticatedPam(req, "/api/v1/pam/avatar", "DELETE");
}
