"use client";

import { AlertBanner, Button } from "@/components/ui/primitives";

export default function BackofficeError({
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
        title="Falha na renderização do Back-Office"
        detail={error.message || "Erro inesperado na rota administrativa."}
      />
      <Button variant="secondary" onClick={() => reset()}>
        Recarregar seção
      </Button>
    </div>
  );
}
