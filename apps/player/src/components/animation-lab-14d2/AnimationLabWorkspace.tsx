"use client";

import dynamic from "next/dynamic";
import Link from "next/link";
import { ArrowLeft, ChevronLeft, ChevronRight, Layers, Pause, Play, RotateCcw, Sparkles } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import {
  CHARACTER_ANIMATION_STATES,
  CHARACTER_ARCHETYPES,
  evaluateCharacterFrame,
  getCharacterStateSpec,
  type CharacterAnimationState,
} from "@/lib/animation-lab-14d2/character-rig";
import {
  DEFAULT_ENVIRONMENT_CONFIG,
  ENVIRONMENT_FLAG_LABELS,
  LIGHTING_MODE_LABELS,
  type EnvironmentConfig,
  type LightingMode,
} from "@/lib/animation-lab-14d2/environment-effects";
import { JadeAudioSynth } from "@/lib/jade-hare-14d4/jade-audio-synth";
import {
  evaluateRabbitFrame,
  getRabbitStateSpec,
  RABBIT_ANIMATION_STATES,
  type RabbitAnimationState,
} from "@/lib/jade-hare-14d4/rabbit-rig";
import {
  AnimationLabProfileStage,
  type LabProfileId,
} from "./AnimationLabProfileStage";
import { NeutralResultOverlay } from "./NeutralResultOverlay";
import { NumericAnimationLab } from "./NumericAnimationLab";

const LazyPixiStage = dynamic(
  () => import("./AnimationLabPixiStage").then((m) => m.AnimationLabPixiStage),
  { ssr: false, loading: () => <div className="h-full w-full bg-[#090f0c]" /> },
);

const OVERLAY_PRESETS = [
  { id: "low", label: "25,00 FCRED", subtitle: "Cenário sintético A · baixa variação", valueMinor: 2500 },
  { id: "mid", label: "450,00 FCRED", subtitle: "Cenário sintético B · variação média", valueMinor: 45000 },
  { id: "high", label: "12.500,00 FCRED", subtitle: "Cenário sintético C · apresentação neutra idêntica", valueMinor: 1250000 },
] as const;

export function AnimationLabWorkspace() {
  const [profile, setProfile] = useState<LabProfileId>("obsidian-bull");
  const [animState, setAnimState] = useState<CharacterAnimationState>("CHARACTER_IDLE");
  const [hareState, setHareState] = useState<RabbitAnimationState>("RABBIT_IDLE");
  const [showSymbolMotion, setShowSymbolMotion] = useState(false);
  const [cinematicSeq, setCinematicSeq] = useState(false);
  const [frame, setFrame] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [playbackRate, setPlaybackRate] = useState<number>(1);
  const [reducedMotion, setReducedMotion] = useState(false);
  const [svgFallback, setSvgFallback] = useState(false);
  const [envConfig, setEnvConfig] = useState<EnvironmentConfig>(DEFAULT_ENVIRONMENT_CONFIG);
  const [overlayOpen, setOverlayOpen] = useState(false);
  const [overlayPresetIdx, setOverlayPresetIdx] = useState(1);

  const overlayTriggerRef = useRef<HTMLButtonElement | null>(null);
  const stateSpec = profile === "jade-hare" ? getRabbitStateSpec(hareState) : getCharacterStateSpec(animState);
  const currentPose = evaluateCharacterFrame(animState, reducedMotion ? 0 : frame);
  const harePose = evaluateRabbitFrame(hareState, reducedMotion ? 0 : frame);
  const activeOverlayPreset = OVERLAY_PRESETS[overlayPresetIdx]!;

  const handleSelectState = (next: CharacterAnimationState) => {
    setAnimState(next);
    setFrame(0);
    setPlaying(true);
  };

  const handleStepFrame = (delta: number) => {
    setPlaying(false);
    setFrame((prev) => {
      const next = prev + delta;
      if (stateSpec.loop) {
        return ((next % stateSpec.durationFrames) + stateSpec.durationFrames) % stateSpec.durationFrames;
      }
      return Math.max(0, Math.min(stateSpec.durationFrames, next));
    });
  };

  const handleResetInitial = () => {
    setAnimState("CHARACTER_IDLE");
    setHareState("RABBIT_IDLE");
    setShowSymbolMotion(false);
    setCinematicSeq(false);
    setEnvConfig(DEFAULT_ENVIRONMENT_CONFIG);
    setFrame(0);
    setPlaying(true);
  };

  const handleFrameReport = useCallback((reportedFrame: number, stoppedAtEnd?: boolean) => {
    setFrame(reportedFrame);
    if (stoppedAtEnd) setPlaying(false);
  }, []);

  const toggleEnvFlag = (key: Exclude<keyof EnvironmentConfig, "lightingMode">) => {
    setEnvConfig((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const setLighting = (lightingMode: LightingMode) => {
    setEnvConfig((prev) => ({ ...prev, lightingMode }));
  };

  return (
    <>
      <div
        id="animation-lab-14d2-root"
        data-testid="animation-lab-root"
        className="min-h-[100dvh] w-full overflow-x-hidden bg-[#070b09] text-[#f8fafc]"
      >
        <header className="sticky top-0 z-20 border-b border-[#25332b] bg-[#0b110e]/95 backdrop-blur">
          <div className="mx-auto flex h-14 max-w-[1280px] items-center justify-between gap-2 px-3 sm:px-5">
            <div className="flex min-w-0 items-center gap-2">
              <Link
                href="/mobile-shell-preview/game-lab-13d2"
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#324339] bg-[#121b16] px-3 text-xs font-bold text-[#fef3c7] hover:border-[#e5b54d]"
              >
                <ArrowLeft aria-hidden="true" className="h-4 w-4" />
                <span>Lab 13D</span>
              </Link>
              <div className="min-w-0">
                <h1 className="truncate text-sm font-extrabold text-[#fef3c7] sm:text-base">
                  Animation Lab 14D.2 · Rig 2D, Materiais &amp; Cena
                </h1>
              </div>
            </div>
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-1 rounded-xl border border-[#2f4538] bg-[#101915] p-1">
                {([
                  { id: "obsidian-bull", label: "Touro" },
                  { id: "guardian-lynx", label: "Lince 14D.3" },
                  { id: "jade-hare", label: "Lebre 14D.4" },
                ] as const).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`lab-profile-${item.id}`}
                    aria-pressed={profile === item.id}
                    onClick={() => {
                      setProfile(item.id);
                      setFrame(0);
                    }}
                    className={`min-h-9 rounded-lg px-2.5 text-xs font-extrabold ${
                      profile === item.id ? "bg-[#15803d] text-[#fefce8]" : "text-[#cbd5e1] hover:text-[#fef3c7]"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <span className="hidden rounded-full border border-[#2f4538] bg-[#111f18] px-2.5 py-1 text-[11px] font-extrabold text-[#86efac] sm:inline-flex">
                LOCAL_ONLY · FCRED
              </span>
            </div>
          </div>
        </header>

        <main className="mx-auto grid max-w-[1280px] grid-cols-1 gap-5 px-3 py-4 sm:px-5 lg:grid-cols-[410px_1fr] lg:items-start">
          {/* Coluna Esquerda: Palco Vertical 9:16 + Timeline */}
          <section className="flex flex-col gap-3">
            <div className="relative mx-auto aspect-[9/16] w-full max-w-[390px] overflow-hidden rounded-3xl border-2 border-[#b98c38]/75 bg-[#090f0c] shadow-2xl">
              {svgFallback || reducedMotion ? (
                <div
                  data-testid="animation-lab-svg-fallback"
                  className="relative flex h-full w-full flex-col items-center justify-end p-6"
                  style={{
                    backgroundImage: `url('${
                      currentPose.materialGoldMix > 0.5 || envConfig.lightingMode === "golden_forge"
                        ? "/art/animation-lab-14d2/env-sanctuary-gold.webp"
                        : "/art/obsidian-bull-13d3/sanctuary-backdrop.webp"
                    }')`,
                    backgroundSize: "cover",
                  }}
                >
                  <picture>
                    <source
                      type="image/webp"
                      srcSet={
                        currentPose.materialGoldMix > 0.5
                          ? "/art/animation-lab-14d2/bull-transformed-gold.webp"
                          : "/art/obsidian-bull-13d3/guardian-bull-idle.webp"
                      }
                    />
                    <img
                      src={
                        currentPose.materialGoldMix > 0.5
                          ? "/art/animation-lab-14d2/bull-transformed-gold.png"
                          : "/art/obsidian-bull-13d3/guardian-bull-idle.png"
                      }
                      alt="Guardião Touro Obsidiana (Modo Estático Acessível)"
                      width={320}
                      height={320}
                      className="h-72 w-auto object-contain"
                    />
                  </picture>
                </div>
              ) : profile !== "obsidian-bull" ? (
                <AnimationLabProfileStage
                  profile={profile}
                  hareState={hareState}
                  lynxState={animState}
                  frame={frame}
                  playing={playing}
                  reducedMotion={reducedMotion}
                  envConfig={envConfig}
                  showSymbolMotion={showSymbolMotion}
                  cinematicSeq={cinematicSeq}
                  onFrameReport={(f) => setFrame(f)}
                />
              ) : (
                <LazyPixiStage
                  animState={animState}
                  frame={frame}
                  playing={playing}
                  playbackRate={playbackRate}
                  reducedMotion={reducedMotion}
                  envConfig={envConfig}
                  onFrameReport={handleFrameReport}
                  onFallbackToggle={() => setSvgFallback(true)}
                />
              )}

              <div className="pointer-events-none absolute top-3 left-3 rounded-lg bg-black/75 px-2.5 py-1 text-[11px] font-bold text-[#fef3c7]">
                {stateSpec.label} · {frame}/{stateSpec.durationFrames}
              </div>
            </div>

            {/* Controles Quadro a Quadro */}
            <div className="rounded-2xl border border-[#2a3830] bg-[#101613] p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="text-xs font-extrabold uppercase tracking-wider text-[#e5b54d]">
                  Inspeção Quadro a Quadro
                </span>
                <span data-testid="anim-frame-readout" className="font-mono text-xs font-bold text-[#86efac]">
                  Quadro {frame} / {stateSpec.durationFrames}
                </span>
              </div>

              <label className="mb-2.5 block">
                <span className="sr-only">Linha do tempo da animação em quadros</span>
                <input
                  data-testid="anim-frame-slider"
                  type="range"
                  min={0}
                  max={stateSpec.durationFrames}
                  value={frame}
                  onChange={(e) => {
                    setPlaying(false);
                    setFrame(Number(e.target.value));
                  }}
                  className="h-2 w-full accent-[#22c55e]"
                />
              </label>

              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  data-testid="anim-play-toggle"
                  onClick={() => setPlaying((p) => !p)}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#22c55e]/70 bg-[#123d28] px-3 text-xs font-extrabold text-[#dcfce7]"
                >
                  {playing ? <Pause aria-hidden="true" className="h-4 w-4" /> : <Play aria-hidden="true" className="h-4 w-4" />}
                  <span>{playing ? "Pausar" : "Reproduzir"}</span>
                </button>
                <button
                  type="button"
                  data-testid="anim-prev-frame"
                  aria-label="Voltar 1 quadro"
                  onClick={() => handleStepFrame(-1)}
                  className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[#304037] bg-[#161f1a] text-[#fef3c7]"
                >
                  <ChevronLeft aria-hidden="true" className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  data-testid="anim-next-frame"
                  aria-label="Avançar 1 quadro"
                  onClick={() => handleStepFrame(1)}
                  className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[#304037] bg-[#161f1a] text-[#fef3c7]"
                >
                  <ChevronRight aria-hidden="true" className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  data-testid="anim-reset-btn"
                  onClick={handleResetInitial}
                  className="inline-flex min-h-11 items-center gap-1 rounded-xl border border-[#99712b] bg-[#251d0e] px-3 text-xs font-bold text-[#fde68a]"
                >
                  <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
                  <span>Reiniciar</span>
                </button>
                <div className="ml-auto flex gap-1">
                  {[0.25, 0.5, 1].map((spd) => (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => setPlaybackRate(spd)}
                      className={`min-h-10 rounded-lg border px-2 font-mono text-xs font-bold ${
                        playbackRate === spd
                          ? "border-[#e5b54d] bg-[#292111] text-[#fef3c7]"
                          : "border-[#2a342e] bg-[#151c18] text-[#94a3b8]"
                      }`}
                    >
                      {spd}×
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </section>

          {/* Coluna Direita: Sistemas de Personagem, Ambiente, Overlay e Numeric Lab */}
          <div className="flex flex-col gap-4">
            {/* 1. Estados Independentes do Character Animation System */}
            <section className="rounded-2xl border border-[#2a3830] bg-[#101613] p-3.5">
              <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-extrabold text-[#fef3c7]">
                  {profile === "jade-hare"
                    ? "1. Lebre de Jade · 14 Controles & Orelhas (14D.4 / 14D.5.1)"
                    : "1. Character Animation System (7 Estados Independentes)"}
                </h2>
                <button
                  type="button"
                  data-testid="anim-reduced-motion-btn"
                  aria-pressed={reducedMotion}
                  onClick={() => setReducedMotion((v) => !v)}
                  className={`min-h-10 rounded-xl border px-3 text-xs font-bold ${
                    reducedMotion
                      ? "border-[#fde047] bg-[#2b230f] text-[#fef08a]"
                      : "border-[#2e3c34] bg-[#151d18] text-[#cbd5e1]"
                  }`}
                >
                  Reduced Motion: {reducedMotion ? "Ativo" : "Desligado"}
                </button>
              </div>
              {profile === "jade-hare" ? (
                <>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {RABBIT_ANIMATION_STATES.map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        data-testid={`hare-state-btn-${st.id}`}
                        aria-pressed={hareState === st.id}
                        onClick={() => {
                          setHareState(st.id);
                          setFrame(0);
                          setPlaying(true);
                        }}
                        className={`flex min-h-11 flex-col items-start justify-center rounded-xl border px-3 py-2 text-left transition-colors ${
                          hareState === st.id
                            ? "border-[#34d399] bg-[#0e3624] text-[#ecfdf5]"
                            : "border-[#27332c] bg-[#141c18] text-[#cbd5e1] hover:border-[#b98c38]"
                        }`}
                      >
                        <span className="text-xs font-extrabold">{st.label}</span>
                        <span className="font-mono text-[10px] text-[#94a3b8]">{st.provenance}</span>
                      </button>
                    ))}
                  </div>
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    <button
                      type="button"
                      data-testid="hare-lab-symbol-motion-btn"
                      aria-pressed={showSymbolMotion}
                      onClick={() => setShowSymbolMotion((v) => !v)}
                      className={`min-h-10 rounded-xl border px-3 text-xs font-bold ${
                        showSymbolMotion ? "border-[#34d399] bg-[#0e3624] text-[#d1fae5]" : "border-[#27332c] bg-[#141c18] text-[#cbd5e1]"
                      }`}
                    >
                      11. Movimento dos Símbolos
                    </button>
                    <button
                      type="button"
                      data-testid="hare-lab-cinematic-btn"
                      aria-pressed={cinematicSeq}
                      onClick={() => {
                        const next = !cinematicSeq;
                        setCinematicSeq(next);
                        if (next) JadeAudioSynth.playCategory("cinematic", true);
                      }}
                      className={`min-h-10 rounded-xl border px-3 text-xs font-bold ${
                        cinematicSeq ? "border-[#fde047] bg-[#2f240e] text-[#fef08a]" : "border-[#27332c] bg-[#141c18] text-[#cbd5e1]"
                      }`}
                    >
                      Sequência Cinematográfica 14D.5.1 + Áudio
                    </button>
                  </div>
                  <div
                    data-testid="hare-telemetry-bar"
                    className="mt-2.5 grid grid-cols-3 gap-1.5 rounded-xl border border-[#243029] bg-[#0a0f0c] p-2 font-mono text-[11px] text-[#cbd5e1] sm:grid-cols-6"
                  >
                    <span>orelhaE:{harePose.leftEarRot.toFixed(2)}</span>
                    <span>orelhaD:{harePose.rightEarRot.toFixed(2)}</span>
                    <span>cabRot:{harePose.headRot.toFixed(2)}</span>
                    <span>brEsq:{harePose.leftArmRot.toFixed(2)}</span>
                    <span>skate:{harePose.skateY.toFixed(1)}</span>
                    <span className="text-[#fbbf24]">ouro:{harePose.goldMix.toFixed(2)}</span>
                  </div>
                </>
              ) : (
                <>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                    {CHARACTER_ANIMATION_STATES.map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        data-testid={`state-btn-${st.id}`}
                        aria-pressed={animState === st.id}
                        onClick={() => handleSelectState(st.id)}
                        className={`flex min-h-11 flex-col items-start justify-center rounded-xl border px-3 py-2 text-left transition-colors ${
                          animState === st.id
                            ? "border-[#34d399] bg-[#0e3624] text-[#ecfdf5]"
                            : "border-[#27332c] bg-[#141c18] text-[#cbd5e1] hover:border-[#b98c38]"
                        }`}
                      >
                        <span className="text-xs font-extrabold">{st.label}</span>
                        <span className="font-mono text-[10px] text-[#94a3b8]">{st.id}</span>
                      </button>
                    ))}
                  </div>
                  <div
                    data-testid="rig-telemetry-bar"
                    className="mt-2.5 grid grid-cols-3 gap-1.5 rounded-xl border border-[#243029] bg-[#0a0f0c] p-2 font-mono text-[11px] text-[#cbd5e1] sm:grid-cols-6"
                  >
                    <span>cabRot:{currentPose.headRot.toFixed(2)}</span>
                    <span>brEsq:{currentPose.leftArmRot.toFixed(2)}</span>
                    <span>brDir:{currentPose.rightArmRot.toFixed(2)}</span>
                    <span>piscar:{currentPose.eyelidClose.toFixed(2)}</span>
                    <span>olhar:{currentPose.gazeX.toFixed(1)}</span>
                    <span className="text-[#fbbf24]">ouro:{currentPose.materialGoldMix.toFixed(2)}</span>
                  </div>
                </>
              )}
            </section>

            {/* 2. Environment Effect System & Iluminação */}
            <section className="rounded-2xl border border-[#2a3830] bg-[#101613] p-3.5">
              <h2 className="mb-2.5 text-sm font-extrabold text-[#fef3c7]">
                2. Environment Effect System &amp; Iluminação
              </h2>
              <div className="mb-3 flex flex-wrap gap-2">
                {(Object.keys(LIGHTING_MODE_LABELS) as LightingMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    data-testid={`lighting-btn-${mode}`}
                    aria-pressed={envConfig.lightingMode === mode}
                    onClick={() => setLighting(mode)}
                    className={`min-h-11 rounded-xl border px-3 text-xs font-extrabold ${
                      envConfig.lightingMode === mode
                        ? "border-[#fbbf24] bg-[#2f240e] text-[#fef3c7]"
                        : "border-[#2a342e] bg-[#151c18] text-[#cbd5e1]"
                    }`}
                  >
                    {LIGHTING_MODE_LABELS[mode]}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-4">
                {ENVIRONMENT_FLAG_LABELS.map((item) => (
                  <button
                    key={item.key}
                    type="button"
                    data-testid={`env-flag-${item.key}`}
                    aria-pressed={envConfig[item.key]}
                    onClick={() => toggleEnvFlag(item.key)}
                    className={`min-h-10 rounded-xl border px-2.5 text-left text-[11px] font-bold ${
                      envConfig[item.key]
                        ? "border-[#34d399]/80 bg-[#0d3322] text-[#d1fae5]"
                        : "border-[#27332c] bg-[#141c18] text-[#94a3b8]"
                    }`}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
            </section>

            {/* 3. Result Overlay System Neutro */}
            <section className="rounded-2xl border border-[#2a3830] bg-[#101613] p-3.5">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-extrabold text-[#fef3c7]">
                    3. Result Overlay System (Neutro)
                  </h2>
                  <p className="text-xs text-[#94a3b8]">
                    Duração e hierarquia idênticas sem escalonamento por valor
                  </p>
                </div>
                <button
                  ref={overlayTriggerRef}
                  type="button"
                  data-testid="open-neutral-overlay-btn"
                  onClick={() => setOverlayOpen(true)}
                  className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-[#e5b54d] bg-[#14452b] px-3.5 text-xs font-extrabold text-[#fefce8]"
                >
                  <Sparkles aria-hidden="true" className="h-4 w-4" />
                  <span>Abrir Overlay Neutro</span>
                </button>
              </div>
              <div className="flex flex-wrap gap-2">
                {OVERLAY_PRESETS.map((preset, idx) => (
                  <button
                    key={preset.id}
                    type="button"
                    data-testid={`overlay-preset-${preset.id}`}
                    onClick={() => setOverlayPresetIdx(idx)}
                    className={`min-h-10 rounded-xl border px-3 text-xs font-bold ${
                      overlayPresetIdx === idx
                        ? "border-[#e5b54d] bg-[#2a2110] text-[#fef3c7]"
                        : "border-[#2a342e] bg-[#151c18] text-[#cbd5e1]"
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            </section>

            {/* 4. Numeric Animation Lab */}
            <NumericAnimationLab reducedMotion={reducedMotion} />

            {/* 5. Matriz de Arquétipos Reutilizáveis */}
            <section className="rounded-2xl border border-[#2a3830] bg-[#101613] p-3.5">
              <div className="mb-2 flex items-center gap-2">
                <Layers aria-hidden="true" className="h-4 w-4 text-[#e5b54d]" />
                <h2 className="text-sm font-extrabold text-[#fef3c7]">
                  4. Arquitetura Reutilizável Multi-Título ({CHARACTER_ARCHETYPES.length} Arquétipos)
                </h2>
              </div>
              <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-3">
                {CHARACTER_ARCHETYPES.map((arch) => (
                  <div
                    key={arch.id}
                    className={`rounded-xl border px-2.5 py-2 text-xs ${
                      arch.implementedInLab
                        ? "border-[#34d399]/70 bg-[#0d2d1e]"
                        : "border-[#26322b] bg-[#141b17]"
                    }`}
                  >
                    <p className="font-extrabold text-[#f8fafc]">{arch.title}</p>
                    <p className="text-[10px] text-[#94a3b8]">
                      {arch.primaryMaterial} → {arch.transformedMaterial}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          </div>
        </main>
      </div>

      <NeutralResultOverlay
        open={overlayOpen}
        onClose={() => setOverlayOpen(false)}
        returnFocusRef={overlayTriggerRef}
        inertTargetId="animation-lab-14d2-root"
        title="Resultado Demonstrativo"
        subtitle={activeOverlayPreset.subtitle}
        valueMinor={activeOverlayPreset.valueMinor}
        reducedMotion={reducedMotion}
      />
    </>
  );
}
