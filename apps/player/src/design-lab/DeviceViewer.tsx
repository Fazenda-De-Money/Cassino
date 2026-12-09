"use client";

import { Monitor, Smartphone, Tablet } from "lucide-react";
import { useState } from "react";

const DEVICES = [
  { key: "desktop", label: "Desktop", w: 1440, h: 900, icon: Monitor },
  { key: "tablet", label: "Tablet", w: 820, h: 1180, icon: Tablet },
  { key: "mobile", label: "Mobile", w: 390, h: 844, icon: Smartphone },
] as const;

/** Abre a interface em LARGURA REAL dentro de um iframe escalado (não é imagem estática). */
export function DeviceViewer({ src, title }: { src: string; title: string }) {
  const [d, setD] = useState<(typeof DEVICES)[number]>(DEVICES[2]);
  const [w, setW] = useState<number>(d.w);
  const scale = Math.min(1, 1080 / d.w, 760 / d.h);
  return (
    <div className="hub-viewer">
      <div className="hub-viewer-bar" role="toolbar" aria-label="Dispositivo">
        {DEVICES.map((x) => (
          <button key={x.key} type="button" aria-pressed={d.key === x.key} onClick={() => { setD(x); setW(x.w); }}>
            <x.icon aria-hidden size={18} strokeWidth={1.75} /> {x.label} <small>{x.w}×{x.h}</small>
          </button>
        ))}
        {d.key === "mobile" ? (
          <label className="hub-width">Largura
            <select value={w} onChange={(e) => setW(Number(e.target.value))}>
              {[320, 360, 390, 414, 430].map((v) => <option key={v} value={v}>{v}px</option>)}
            </select>
          </label>
        ) : null}
        <a href={src} target="_blank" rel="noopener">Abrir em tela cheia</a>
      </div>
      <div className="hub-stage" style={{ height: d.h * scale + 2 }}>
        <iframe
          key={`${d.key}-${w}`}
          title={`${title} — ${d.label}`}
          src={src}
          width={w}
          height={d.h}
          style={{ transform: `scale(${scale})` }}
        />
      </div>
    </div>
  );
}
