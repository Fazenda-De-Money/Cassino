"use client";

import { X } from "lucide-react";
import { useRef } from "react";
import { useModalAccessibility } from "@/components/layout/mobile/useModalAccessibility";
import { LYNX_SYMBOLS, PAYLINES_3X3 } from "@/lib/guardian-lynx-14d/symbols";

export interface GuardianLynxInfoModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly returnFocusRef: React.RefObject<HTMLButtonElement | null>;
  readonly inertTargetId: string;
  readonly reducedMotion: boolean;
  readonly onToggleReducedMotion: () => void;
  readonly fallbackActive: boolean;
  readonly onToggleFallback: () => void;
  readonly technicalInfo: {
    readonly sessionId: string;
    readonly dataSource: string;
    readonly ruleLabel: string;
    readonly combination: string;
    readonly webglSupported: boolean;
  };
}

function Payline3x3MiniDiagram({ line, index }: { line: readonly [number, number, number]; index: number }) {
  return (
    <div className="flex items-center gap-1.5 rounded-lg border border-[#612128] bg-[#21090d] px-2 py-1.5">
      <span className="w-4 font-mono text-[10px] font-bold text-[#fde68a]">{String(index + 1).padStart(2, "0")}</span>
      <svg viewBox="0 0 38 28" className="h-6 w-8" aria-hidden="true">
        {[0, 1, 2].map((col) =>
          [0, 1, 2].map((row) => {
            const x = 3 + col * 11;
            const y = 3 + row * 8;
            const active = line[col] === row;
            return (
              <rect
                key={`${col}-${row}`}
                x={x}
                y={y}
                width={8}
                height={6}
                rx={1.5}
                fill={active ? "#facc15" : "#42181e"}
                stroke={active ? "#fef08a" : "#6f2e37"}
                strokeWidth={0.7}
              />
            );
          }),
        )}
      </svg>
    </div>
  );
}

export function GuardianLynxInfoModal({
  open,
  onClose,
  returnFocusRef,
  inertTargetId,
  reducedMotion,
  onToggleReducedMotion,
  fallbackActive,
  onToggleFallback,
  technicalInfo,
}: GuardianLynxInfoModalProps) {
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
        aria-labelledby="lynx-info-title"
        data-testid="lab-info-modal"
        className="max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-[#e5b84b] bg-[#1a090c] p-4 text-[#fefce8] shadow-2xl"
      >
        <div className="mb-3 flex items-center justify-between gap-2 border-b border-[#4c1920] pb-2.5">
          <div>
            <h2 id="lynx-info-title" className="text-base font-extrabold text-[#fef3c7]">
              Guardião Lince Esmeralda · Guia Visual
            </h2>
            <p className="text-xs font-medium text-[#86efac]">
              Grade simétrica 3×3 · Créditos fictícios FCRED
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            aria-label="Fechar informações"
            onClick={onClose}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[#612128] bg-[#2a0e13] text-[#fef3c7]"
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>

        <section className="mb-4">
          <h3 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-[#fcd34d]">
            Símbolos Ilustrados (7 níveis)
          </h3>
          <div className="grid grid-cols-2 gap-2">
            {LYNX_SYMBOLS.map((sym) => (
              <div
                key={sym.id}
                className="flex items-center gap-2 rounded-xl border border-[#4c1920] bg-[#260c11] p-2"
              >
                <picture className="h-10 w-10 shrink-0 rounded-lg bg-[#f7ebd3] p-1">
                  <source type="image/webp" srcSet={sym.webpSrc} />
                  <img src={sym.pngSrc} alt={sym.name} width={40} height={40} className="h-full w-full object-contain" />
                </picture>
                <div className="min-w-0">
                  <p className="truncate text-xs font-bold text-[#fefce8]">{sym.name}</p>
                  <p className="text-[11px] font-semibold text-[#fbbf24]">Ref. {sym.referencePoints}</p>
                </div>
              </div>
            ))}
          </div>
        </section>

        <section className="mb-4">
          <h3 className="mb-2 text-xs font-extrabold uppercase tracking-wider text-[#fcd34d]">
            5 Linhas de Leitura (3×3)
          </h3>
          <div className="grid grid-cols-3 gap-1.5 sm:grid-cols-5">
            {PAYLINES_3X3.map((line, i) => (
              <Payline3x3MiniDiagram key={i} line={line} index={i} />
            ))}
          </div>
        </section>

        <section className="mb-3 space-y-2">
          <button
            type="button"
            data-testid="lab-reduced-motion-toggle"
            aria-pressed={reducedMotion}
            onClick={onToggleReducedMotion}
            className="flex min-h-11 w-full items-center justify-between rounded-xl border border-[#5b2129] bg-[#260d12] px-3.5 text-sm font-bold text-[#fefce8]"
          >
            <span>Movimento Reduzido</span>
            <span className="text-xs text-[#fbbf24]">{reducedMotion ? "Ativo" : "Desligado"}</span>
          </button>
          <button
            type="button"
            data-testid="lab-fallback-toggle"
            aria-pressed={fallbackActive}
            onClick={onToggleFallback}
            className="flex min-h-11 w-full items-center justify-between rounded-xl border border-[#5b2129] bg-[#260d12] px-3.5 text-sm font-bold text-[#fefce8]"
          >
            <span>Modo Acessível (SVG)</span>
            <span className="text-xs text-[#fbbf24]">{fallbackActive ? "Ativo" : "Desligado"}</span>
          </button>
        </section>

        <details className="rounded-xl border border-[#45171d] bg-[#140608] p-2.5 text-xs text-[#e2e8f0]">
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
