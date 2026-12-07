export const LIGHTING_PRESETS = [
  "sanctuary_emerald",
  "golden_forge",
  "twilight_obsidian",
] as const;

export type LightingPreset = (typeof LIGHTING_PRESETS)[number];

export interface LightingPresetMeta {
  readonly id: LightingPreset;
  readonly label: string;
  readonly primaryColorHex: number;
  readonly rimColorHex: number;
  readonly goldBackdropMix: number;
  readonly vignetteAlpha: number;
}

export const LIGHTING_PRESET_MAP: Record<LightingPreset, LightingPresetMeta> = {
  sanctuary_emerald: {
    id: "sanctuary_emerald",
    label: "Santuário Esmeralda",
    primaryColorHex: 0x22c55e,
    rimColorHex: 0xf7d06b,
    goldBackdropMix: 0,
    vignetteAlpha: 0.28,
  },
  golden_forge: {
    id: "golden_forge",
    label: "Forja Dourada",
    primaryColorHex: 0xf59e0b,
    rimColorHex: 0xfef08a,
    goldBackdropMix: 1,
    vignetteAlpha: 0.18,
  },
  twilight_obsidian: {
    id: "twilight_obsidian",
    label: "Crepúsculo Obsidiana",
    primaryColorHex: 0x38bdf8,
    rimColorHex: 0x34d399,
    goldBackdropMix: 0.25,
    vignetteAlpha: 0.46,
  },
};

export interface EnvironmentEffectsConfig {
  readonly particles: boolean;
  readonly volumetricLight: boolean;
  readonly metallicReflections: boolean;
  readonly clouds: boolean;
  readonly clothMotion: boolean;
  readonly animatedGradient: boolean;
  readonly shadows: boolean;
  readonly parallax: boolean;
  readonly lightingShift: boolean;
  readonly chromaticTransition: boolean;
  readonly lightingPreset: LightingPreset;
}

export const DEFAULT_ENVIRONMENT_CONFIG: EnvironmentEffectsConfig = {
  particles: true,
  volumetricLight: true,
  metallicReflections: true,
  clouds: true,
  clothMotion: true,
  animatedGradient: true,
  shadows: true,
  parallax: true,
  lightingShift: true,
  chromaticTransition: true,
  lightingPreset: "sanctuary_emerald",
};

export const ENVIRONMENT_EFFECT_LABELS: ReadonlyArray<{
  key: Exclude<keyof EnvironmentEffectsConfig, "lightingPreset">;
  label: string;
}> = [
  { key: "particles", label: "Partículas decorativas" },
  { key: "volumetricLight", label: "Luz volumétrica simulada" },
  { key: "metallicReflections", label: "Reflexos metálicos" },
  { key: "clouds", label: "Nuvens em deriva" },
  { key: "clothMotion", label: "Movimento de tecidos" },
  { key: "animatedGradient", label: "Gradiente atmosférico animado" },
  { key: "shadows", label: "Sombra projetada dinâmica" },
  { key: "parallax", label: "Parallax de profundidade" },
  { key: "lightingShift", label: "Mudança de iluminação" },
  { key: "chromaticTransition", label: "Transição cromática" },
];

export interface EnvironmentFrameSample {
  readonly parallaxOffsetX: number;
  readonly parallaxOffsetY: number;
  readonly cloudDriftX: number;
  readonly rayRotationRad: number;
  readonly rayAlpha: number;
  readonly gradientShiftAlpha: number;
  readonly shadowScaleX: number;
  readonly specularRatio: number;
  readonly clothWaveOffset: number;
  readonly activeEffectsCount: number;
  readonly backdropGoldMix: number;
}

export function countActiveEnvironmentEffects(cfg: EnvironmentEffectsConfig): number {
  return ENVIRONMENT_EFFECT_LABELS.reduce((acc, item) => acc + (cfg[item.key] ? 1 : 0), 0);
}

export function evaluateEnvironmentFrame(
  cfg: EnvironmentEffectsConfig,
  timeSec: number,
  materialGoldMix: number,
  elevationOffsetY: number,
  reducedMotion = false,
): EnvironmentFrameSample {
  const activeEffectsCount = countActiveEnvironmentEffects(cfg);
  const preset = LIGHTING_PRESET_MAP[cfg.lightingPreset];
  const backdropGoldMix = cfg.lightingShift
    ? Math.max(preset.goldBackdropMix, cfg.chromaticTransition ? materialGoldMix * 0.92 : preset.goldBackdropMix)
    : 0;

  if (reducedMotion) {
    return {
      parallaxOffsetX: 0,
      parallaxOffsetY: 0,
      cloudDriftX: 0,
      rayRotationRad: 0,
      rayAlpha: cfg.volumetricLight ? 0.24 : 0,
      gradientShiftAlpha: cfg.animatedGradient ? 0.2 : 0,
      shadowScaleX: cfg.shadows ? 1 : 0,
      specularRatio: cfg.metallicReflections ? 0.5 : -1,
      clothWaveOffset: 0,
      activeEffectsCount,
      backdropGoldMix,
    };
  }

  const elevFactor = Math.max(0.78, Math.min(1.06, 1 - Math.abs(elevationOffsetY) * 0.01));
  return {
    parallaxOffsetX: cfg.parallax ? Math.sin(timeSec * 0.85) * 11 : 0,
    parallaxOffsetY: cfg.parallax ? Math.cos(timeSec * 0.65) * 6 : 0,
    cloudDriftX: cfg.clouds ? Math.sin(timeSec * 0.55) * 24 : 0,
    rayRotationRad: cfg.volumetricLight ? timeSec * 0.28 : 0,
    rayAlpha: cfg.volumetricLight ? 0.22 + 0.14 * (0.5 + 0.5 * Math.sin(timeSec * 1.4)) : 0,
    gradientShiftAlpha: cfg.animatedGradient ? 0.14 + 0.14 * (0.5 + 0.5 * Math.sin(timeSec * 1.1)) : 0,
    shadowScaleX: cfg.shadows ? elevFactor : 0,
    specularRatio: cfg.metallicReflections ? (timeSec * 0.55) % 1 : -1,
    clothWaveOffset: cfg.clothMotion ? Math.sin(timeSec * 3.1) * 10 : 0,
    activeEffectsCount,
    backdropGoldMix,
  };
}
