"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useEffect } from "react";
import { EmeraldEntranceScene } from "@/components/auth-18c/EmeraldEntranceScene";

function RecoverSceneWrapper() {
  const searchParams = useSearchParams();
  const initialToken = searchParams.get("token");

  // Remove eventual token da barra de endereço sem expor em histórico ou logs.
  useEffect(() => {
    if (typeof window !== "undefined" && window.location.search.includes("token=")) {
      window.history.replaceState(null, "", "/recover");
    }
  }, []);

  return <EmeraldEntranceScene initialMode="recover" initialResetToken={initialToken} />;
}

export default function RecoverPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-[#0b1411]" />}>
      <RecoverSceneWrapper />
    </Suspense>
  );
}
