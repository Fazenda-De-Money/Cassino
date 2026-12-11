"use client";

import { useState } from "react";
import { BRAND } from "@/config/brand";
import "./chip-preloader.css";

/** Camadas da lateral da ficha (empilhadas no eixo Z para dar espessura real em 3D). */
const EDGE_LAYERS = 14;

interface ChipPreloaderProps {
  /** true quando o carregamento real terminou: dispara o fade-out e desmonta ao fim da transição. */
  done: boolean;
  label?: string;
}

/**
 * Preloader da NobreBet: emblema oficial em medalha grafite e bronze girando 360° no eixo Y
 * com perspectiva e espessura 3D pura em CSS. Sem atraso artificial: some assim que `done` vira true.
 */
export function ChipPreloader({ done, label = "Carregando" }: ChipPreloaderProps) {
  const [hidden, setHidden] = useState(false);
  const [lastDone, setLastDone] = useState(done);
  if (done !== lastDone) {
    setLastDone(done);
    if (!done) setHidden(false);
  }
  if (hidden) return null;

  return (
    <div
      className="chip-pre"
      data-state={done ? "saindo" : "ativo"}
      role="status"
      aria-live="polite"
      aria-busy={!done}
      onTransitionEnd={(e) => {
        if (done && e.target === e.currentTarget) setHidden(true);
      }}
    >
      <div className="chip-stage" aria-hidden>
        <div className="chip">
          {Array.from({ length: EDGE_LAYERS }, (_, i) => (
            <span key={i} className="chip-edge" style={{ "--i": i } as React.CSSProperties} />
          ))}
          <span className="chip-face chip-front">
            <img src={BRAND.assets.symbol} alt="" width={112} height={112} decoding="async" />
          </span>
          <span className="chip-face chip-back">
            <img src={BRAND.assets.symbol} alt="" width={112} height={112} decoding="async" />
          </span>
        </div>
        <span className="chip-shadow" />
      </div>
      <p className="chip-label">{label}</p>
    </div>
  );
}
