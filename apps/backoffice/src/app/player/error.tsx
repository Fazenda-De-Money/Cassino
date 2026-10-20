"use client";

import { AlertBanner, Button } from "@/components/ui/primitives";

export default function PlayerError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="mx-auto max-w-2xl space-y-4 p-6">
      <AlertBanner
        kind="error"
        title="Falha no Portal PAM"
        detail={error.message || "Erro inesperado ao exibir dados do portal."}
      />
      <Button variant="secondary" onClick={() => reset()}>
        Tentar novamente
      </Button>
    </div>
  );
}
