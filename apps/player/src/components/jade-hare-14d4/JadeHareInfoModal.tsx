"use client";

import { Volume2, X } from "lucide-react";
import { useRef } from "react";
import { useModalAccessibility } from "@/components/layout/mobile/useModalAccessibility";
import { HARE_SYMBOLS, PAYLINES_HARE_343 } from "@/lib/jade-hare-14d4/symbols";

export interface JadeHareInfoModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly returnFocusRef: React.RefObject<HTMLButtonElement | null>;
  readonly inertTargetId: string;
  readonly reducedMotion: boolean;
  readonly onToggleReducedMotion: () => void;
  readonly fallbackActive: boolean;
  readonly onToggleFallback: () => void;
  readonly soundEnabled: boolean;
  readonly onToggleSound: () => void;
  readonly audioVolume: number;
  readonly onChangeVolume: (next: number) => void;
  readonly technicalInfo: {
    readonly sessionId: string;
    readonly dataSource: string;
    readonly ruleLabel: string;
    readonly combination: string;
    readonly webglSupported: boolean;
  };
}

function Hare343MiniLine({ line, index }: { line: readonly [number, number, number]; index: number }) {
  const counts = [3, 4, 3] as const;
  return (
    <div className="flex items-center gap-1.5 rounded-lg border border-[#4c1d95] bg-[#16194a] px-2 py-1.5">
      <span className="w-4 font-mono text-[10px] font-bold text-[#fde68a]">{String(index + 1).padStart(2, "0")}</span>
      <svg viewBox="0 0 38 34" className="h-7 w-8" aria-hidden="true">
        {counts.map((rows, col) =>
          Array.from({ length: rows }, (_, row) => {
            const x = 3 + col * 11;
            const y = (col === 1 ? 1 : 5) + row * 8;
            const active = line[col] === row;
            return (
              <rect
                key={`${col}-${row}`}
                x={x}
                y={y}
                width={8}
                height={6}
                rx={1.5}
                fill={active ? "#facc15" : "#312e81"}
                stroke={active ? "#fef08a" : "#6366f1"}
                strokeWidth={0.7}
              />
            );
          }),
        )}
      </svg>
    </div>
  );
}

export function JadeHareInfoModal({
  open,
  onClose,
  returnFocusRef,
  inertTargetId,
  reducedMotion,
  onToggleReducedMotion,
  fallbackActive,
  onToggleFallback,
  soundEnabled,
  onToggleSound,
  audioVolume,
  onChangeVolume,
  technicalInfo,
}: JadeHareInfoModalProps) {
  const panelRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef<HTMLButtonElement | null>(null);

  useModalAccessibility({
    open,
    panelRef,
    initialFocusRef: closeRef,
    returnFocusRef,
    inertTargetId,
    autoCloseMinWidthPx: 99999,
    onClose,
  });

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-3 sm:items-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="hare-info-title"
        data-testid="lab-info-modal"
        className="max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-[#f4cb58] bg-[#131138] p-4 text-[#fefce8] shadow-2xl"
      >
        <div className="mb-3 flex items-center justify-between gap-2 border-b border-[#312e81] pb-2.5">
          <div>
            <h2 id="hare-info-title" className="text-base font-extrabold text-[#fef3c7]">
              Lebre de Jade · Guia 3-4-3
            </h2>
            <p className="text-xs font-medium text-[#86efac]">
              Arquétipo urbano-oriental · Créditos fictícios FCRED
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            aria-label="Fechar informações"
            onClick={onClose}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[#4c1d95] bg-[#1e1b4b] text-[#fef3c7]"
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>

        <section className="mb-4">
          <h3 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-[#fcd34d]">
            Símbolos Ilustrados &amp; Placa Sintética (8 itens)
          </h3>
          <div className="grid grid-cols-2 gap-2">
            {HARE_SYMBOLS.map((sym) => (
              <div
                key={sym.id}
                className="flex items-center gap-2 rounded-xl border border-[#312e81] bg-[#1e1b4b] p-2"
              >
                <picture className="h-10 w-10 shrink-0 rounded-lg bg-[#0f172a] p-1">
                  <source type="image/webp" srcSet={sym.webpSrc} />
                  <img src={sym.pngSrc} alt={sym.name} width={40} height={40} className="h-full w-full object-contain" />
                </picture>
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-[#fefce8]">{sym.name}</p>
                  <p className="text-[11px] font-semibold text-[#fbbf24]">
                    {sym.isPrize ? "Sintético" : `Ref. ${sym.referencePoints}`}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="mb-4">
          <h3 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-[#fcd34d]">
            10 Linhas de Leitura (3-4-3)
          </h3>
          <div className="grid grid-cols-5 gap-1.5">
            {PAYLINES_HARE_343.map((line, i) => (
              <Hare343MiniLine key={i} line={line} index={i} />
            ))}
          </div>
        </section>

        <section className="mb-3 space-y-2">
          <div className="flex min-h-11 items-center justify-between gap-3 rounded-xl border border-[#312e81] bg-[#1e1b4b] px-3.5 text-sm font-bold">
            <button
              type="button"
              onClick={onToggleSound}
              className="inline-flex min-h-9 items-center gap-1.5 text-[#fefce8]"
            >
              <Volume2 aria-hidden="true" className="h-4 w-4 text-[#86efac]" />
              <span>Áudio: {soundEnabled ? "Ativo" : "Mudo"}</span>
            </button>
            <input
              aria-label="Volume do áudio sintético"
              type="range"
              min={0}
              max={100}
              value={Math.round(audioVolume * 100)}
              onChange={(e) => onChangeVolume(Number(e.target.value) / 100)}
              className="w-28 accent-[#34d399]"
            />
          </div>
          <button
            type="button"
            data-testid="lab-reduced-motion-toggle"
            aria-pressed={reducedMotion}
            onClick={onToggleReducedMotion}
            className="flex min-h-11 w-full items-center justify-between rounded-xl border border-[#312e81] bg-[#1e1b4b] px-3.5 text-sm font-bold text-[#fefce8]"
          >
            <span>Movimento Reduzido</span>
            <span className="text-xs text-[#fbbf24]">{reducedMotion ? "Ativo" : "Desligado"}</span>
          </button>
          <button
            type="button"
            data-testid="lab-fallback-toggle"
            aria-pressed={fallbackActive}
            onClick={onToggleFallback}
            className="flex min-h-11 w-full items-center justify-between rounded-xl border border-[#312e81] bg-[#1e1b4b] px-3.5 text-sm font-bold text-[#fefce8]"
          >
            <span>Modo Acessível (SVG)</span>
            <span className="text-xs text-[#fbbf24]">{fallbackActive ? "Ativo" : "Desligado"}</span>
          </button>
        </section>

        <details className="rounded-xl border border-[#312e81] bg-[#0d0c24] p-2.5 text-xs text-[#e2e8f0]">
          <summary className="cursor-pointer font-bold text-[#cbd5e1]">
            Área Técnica e Auditoria Local
          </summary>
          <div className="mt-2 space-y-1 font-mono text-[11px]">
            <p>Fonte: {technicalInfo.dataSource}</p>
            <p>Sessão: {technicalInfo.sessionId}</p>
            <p>Regra EventBook: {technicalInfo.ruleLabel} ({technicalInfo.combination})</p>
            <p>WebGL ativo: {technicalInfo.webglSupported ? "Sim" : "Fallback SVG"}</p>
            <p>Escopo: LOCAL_ONLY · FCRED fictício · Sem apostas · Sem autoplay.</p>
          </div>
        </details>
      </div>
    </div>
  );
}
