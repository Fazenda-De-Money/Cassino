"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { EmeraldEntranceScene } from "@/components/auth-18c/EmeraldEntranceScene";
import { resolveSafeRedirectPath } from "@/lib/auth/safe-redirect";

function LoginSceneWrapper() {
  const searchParams = useSearchParams();
  const expired =
    searchParams.get("reason") === "session_expired" || searchParams.get("expired") === "1";
  const nextPath = resolveSafeRedirectPath(searchParams.get("next"), "/wallet");

  return (
    <EmeraldEntranceScene
      initialMode="login"
      initialReason={expired ? "session_expired" : null}
      nextPath={nextPath}
    />
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#0b1411]" />}>
      <LoginSceneWrapper />
    </Suspense>
  );
}
