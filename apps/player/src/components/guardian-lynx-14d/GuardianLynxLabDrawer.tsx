"use client";

import { Pause, Play, RotateCcw, Sparkles, Volume2, VolumeX, X } from "lucide-react";
import { useRef } from "react";
import { useModalAccessibility } from "@/components/layout/mobile/useModalAccessibility";
import {
  LYNX_EXPRESSIONS,
  LYNX_POSES,
  type LynxExpressionId,
  type LynxPoseId,
  type LynxSceneState,
} from "@/lib/guardian-lynx-14d/scene-controller";

export interface GuardianLynxLabDrawerProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly returnFocusRef: React.RefObject<HTMLButtonElement | null>;
  readonly inertTargetId: string;
  readonly scene: LynxSceneState;
  readonly soundEnabled: boolean;
  readonly volume: number;
  readonly onSelectExpression: (id: LynxExpressionId) => void;
  readonly onSelectPose: (id: LynxPoseId) => void;
  readonly onToggleGolden: () => void;
  readonly onTogglePause: () => void;
  readonly onResetScene: () => void;
  readonly onToggleSound: () => void;
  readonly onChangeVolume: (vol: number) => void;
}

export function GuardianLynxLabDrawer({
  open,
  onClose,
  returnFocusRef,
  inertTargetId,
  scene,
  soundEnabled,
  volume,
  onSelectExpression,
  onSelectPose,
  onToggleGolden,
  onTogglePause,
  onResetScene,
  onToggleSound,
  onChangeVolume,
}: GuardianLynxLabDrawerProps) {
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
        aria-labelledby="lynx-lab-title"
        data-testid="lynx-lab-drawer"
        className="max-h-[88dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-[#d9b56a] bg-[#0b1411] p-4 text-[#f5f7f4] shadow-2xl"
      >
        <div className="mb-3 flex items-center justify-between gap-2 border-b border-[#2b483a] pb-2.5">
          <div>
            <h2 id="lynx-lab-title" className="font-[var(--font-display)] text-base font-bold text-[#f5f7f4]">
              Laboratório V2 · Atuação do Guardião
            </h2>
            <p className="text-xs text-[#b8c9c0]">
              Fase da cena:{" "}
              <span data-testid="lynx-scene-phase" className="font-mono font-bold text-[#10c27a]">
                {scene.phase}
              </span>
            </p>
          </div>
          <button
            ref={closeRef}
            type="button"
            aria-label="Fechar laboratório de atuação"
            onClick={onClose}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[#2b483a] bg-[#11241d] text-[#f5f7f4]"
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>

        <section className="mb-4">
          <h3 className="mb-2 font-sans text-xs font-bold uppercase tracking-wider text-[#d9b56a]">
            Expressões Faciais (6)
          </h3>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {LYNX_EXPRESSIONS.map((item) => {
              const active = scene.expression === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`lynx-exp-${item.id}`}
                  aria-pressed={active}
                  onClick={() => onSelectExpression(item.id)}
                  className={`min-h-11 rounded-xl border px-2.5 text-xs font-semibold transition-colors ${
                    active
                      ? "border-[#10c27a] bg-[#0a5b3f] text-[#f5f7f4]"
                      : "border-[#2b483a] bg-[#11241d] text-[#b8c9c0] hover:text-[#f5f7f4]"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </section>

        <section className="mb-4">
          <h3 className="mb-2 font-sans text-xs font-bold uppercase tracking-wider text-[#d9b56a]">
            Poses Corporais (6)
          </h3>
          <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
            {LYNX_POSES.map((item) => {
              const active = scene.pose === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  data-testid={`lynx-pose-${item.id}`}
                  aria-pressed={active}
                  onClick={() => onSelectPose(item.id)}
                  className={`min-h-11 rounded-xl border px-2.5 text-xs font-semibold transition-colors ${
                    active
                      ? "border-[#10c27a] bg-[#0a5b3f] text-[#f5f7f4]"
                      : "border-[#2b483a] bg-[#11241d] text-[#b8c9c0] hover:text-[#f5f7f4]"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </section>

        <section className="mb-4 grid grid-cols-3 gap-2">
          <button
            type="button"
            data-testid="lynx-golden-toggle"
            aria-pressed={scene.goldenActive}
            onClick={onToggleGolden}
            className={`inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border px-2 text-xs font-bold ${
              scene.goldenActive
                ? "border-[#d9b56a] bg-[#d9b56a] text-[#0b1411]"
                : "border-[#d9b56a]/60 bg-[#11241d] text-[#d9b56a]"
            }`}
          >
            <Sparkles aria-hidden="true" className="h-3.5 w-3.5" />
            <span>Dourada</span>
          </button>

          <button
            type="button"
            data-testid="lynx-pause-toggle"
            aria-pressed={scene.paused}
            onClick={onTogglePause}
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-[#2b483a] bg-[#11241d] px-2 text-xs font-bold text-[#f5f7f4]"
          >
            {scene.paused ? <Play aria-hidden="true" className="h-3.5 w-3.5" /> : <Pause aria-hidden="true" className="h-3.5 w-3.5" />}
            <span>{scene.paused ? "Retomar" : "Pausar"}</span>
          </button>

          <button
            type="button"
            data-testid="lynx-reset-scene-btn"
            onClick={onResetScene}
            className="inline-flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-[#2b483a] bg-[#11241d] px-2 text-xs font-bold text-[#b8c9c0] hover:text-[#f5f7f4]"
          >
            <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
            <span>Reset</span>
          </button>
        </section>

        <section className="rounded-xl border border-[#2b483a] bg-[#11241d] p-3">
          <div className="mb-2 flex items-center justify-between gap-2">
            <span className="text-xs font-bold text-[#f5f7f4]">Áudio Original do Templo</span>
            <button
              type="button"
              onClick={onToggleSound}
              aria-pressed={!soundEnabled}
              className="inline-flex min-h-9 items-center gap-1 rounded-lg border border-[#2b483a] bg-[#0b1411] px-2.5 text-xs font-semibold text-[#d9b56a]"
            >
              {soundEnabled ? <Volume2 aria-hidden="true" className="h-3.5 w-3.5" /> : <VolumeX aria-hidden="true" className="h-3.5 w-3.5" />}
              <span>{soundEnabled ? "Som ativo" : "Mudo"}</span>
            </button>
          </div>
          <label className="flex items-center gap-3 text-xs text-[#b8c9c0]">
            <span>Volume</span>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(volume * 100)}
              aria-label="Volume do áudio do templo"
              onChange={(e) => onChangeVolume(Number(e.target.value) / 100)}
              className="flex-1 accent-[#10c27a]"
            />
            <span className="w-9 text-right font-mono">{Math.round(volume * 100)}%</span>
          </label>
        </section>
      </div>
    </div>
  );
}
