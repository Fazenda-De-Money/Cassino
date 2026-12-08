"use client";

import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { EmeraldEntranceScene } from "@/components/auth-18c/EmeraldEntranceScene";
import { resolveSafeRedirectPath } from "@/lib/auth/safe-redirect";

function RegisterSceneWrapper() {
  const searchParams = useSearchParams();
  const nextPath = resolveSafeRedirectPath(searchParams.get("next"), "/wallet");

  return <EmeraldEntranceScene initialMode="register" nextPath={nextPath} />;
}

export default function RegisterPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#0b1411]" />}>
      <RegisterSceneWrapper />
    </Suspense>
  );
}
