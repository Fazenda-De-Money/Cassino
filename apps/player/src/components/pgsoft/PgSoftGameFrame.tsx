"use client";

import { useEffect, useState } from "react";

interface PgSoftGameFrameProps {
  gameCode: string;
  name: string;
}

/**
 * Embeda o build H5 original num iframe: a página do jogo vive no
 * `pgsoft-h5` (:80), com CSP própria, então o frame não herda o CSP
 * restrito do player.
 */
export function PgSoftGameFrame({ gameCode, name }: PgSoftGameFrameProps) {
  const [launchUrl, setLaunchUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    fetch("/api/pg/launch", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ gameCode }),
    })
      .then((response) => response.json())
      .then((data: { launchUrl?: string; error?: string }) => {
        if (!alive) return;
        if (data.launchUrl) setLaunchUrl(data.launchUrl);
        else setError(data.error ?? "LANCHAMENTO_FALHOU");
      })
      .catch(() => {
        if (alive) setError("SERVICO_PGSOFT_INDISPONIVEL");
      });
    return () => {
      alive = false;
    };
  }, [gameCode]);

  if (error) {
    return (
      <p className="rounded-md border border-red-900 bg-red-950 p-4 text-sm text-red-200">
        Não foi possível abrir {name}: {error}. O serviço <code>pgsoft-h5</code> está de pé?
      </p>
    );
  }

  if (!launchUrl) {
    return (
      <p className="p-4 text-sm text-zinc-400">
        Abrindo {name} no motor PG Soft…
      </p>
    );
  }

  return (
    <iframe
      src={launchUrl}
      title={name}
      allow="autoplay; fullscreen"
      // Retrato e estreito de propósito: o canvas WebGL do H5 rasteriza por
      // pixel, e em navegador sem GPU a área do iframe é o que trava a aba.
      className="mx-auto h-[70vh] w-full max-w-[430px] rounded-md border border-zinc-800 bg-black"
    />
  );
}