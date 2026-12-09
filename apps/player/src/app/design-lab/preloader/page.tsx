"use client";

import Link from "next/link";
import { useState } from "react";
import { ChipPreloader } from "@/components/ui/ChipPreloader";

/** Rota experimental para aprovação visual do preloader antes de integrá-lo ao site. */
export default function PreloaderLab() {
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  // Carregamento real: busca um asset sem cache e some exatamente quando ele chega (sem atraso artificial).
  async function realLoad() {
    setBusy(true);
    setDone(false);
    try {
      const res = await fetch(`/art/auth-18c/backdrops/sanctuary-guardians-emerald.webp?t=${Date.now()}`, { cache: "no-store" });
      await res.blob();
    } finally {
      setDone(true);
      setBusy(false);
    }
  }

  return (
    <div className="hub">
      <header className="hub-head">
        <p className="hub-env">Experimento · aguardando aprovação visual</p>
        <h1>Preloader da ficha</h1>
        <p className="hub-lead">
          Conteúdo de exemplo por trás do preloader.{" "}
          <Link href="/design-lab" style={{ textDecoration: "underline", textUnderlineOffset: "3px" }}>
            Voltar ao Design Lab
          </Link>
        </p>
      </header>
      <div className="chip-lab-tools" role="group" aria-label="Controles do preloader">
        <button type="button" onClick={() => setDone(true)} disabled={done}>Concluir carregamento</button>
        <button type="button" onClick={realLoad} disabled={busy}>Carregamento real</button>
        <button type="button" onClick={() => setDone(false)} disabled={!done}>Mostrar de novo</button>
      </div>
      <ChipPreloader done={done} />
    </div>
  );
}
