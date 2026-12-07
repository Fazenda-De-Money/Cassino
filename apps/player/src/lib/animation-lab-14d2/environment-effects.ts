export type LightingMode = "sanctuary_emerald" | "golden_forge" | "twilight_mist";

export interface EnvironmentConfig {
  readonly lightingMode: LightingMode;
  readonly particles: boolean;
  readonly volumetricLight: boolean;
  readonly metallicReflections: boolean;
  readonly clouds: boolean;
  readonly fabricMotion: boolean;
  readonly animatedGradients: boolean;
  readonly shadows: boolean;
  readonly parallax: boolean;
}

export const DEFAULT_ENVIRONMENT_CONFIG: EnvironmentConfig = {
  lightingMode: "sanctuary_emerald",
  particles: true,
  volumetricLight: true,
  metallicReflections: true,
  clouds: true,
  fabricMotion: true,
  animatedGradients: true,
  shadows: true,
  parallax: true,
};

export interface LightingSnapshot {
  readonly goldBackdropAlpha: number;
  readonly skyTintHex: number;
  readonly rayColorHex: number;
  readonly gradientAlpha: number;
  readonly label: string;
}

export const LIGHTING_MODE_LABELS: Record<LightingMode, string> = {
  sanctuary_emerald: "Santuário Esmeralda",
  golden_forge: "Forja Dourada",
  twilight_mist: "Crepúsculo Místico",
};

export const ENVIRONMENT_FLAG_LABELS: ReadonlyArray<{
  readonly key: Exclude<keyof EnvironmentConfig, "lightingMode">;
  readonly label: string;
}> = [
  { key: "particles", label: "Partículas Decorativas" },
  { key: "volumetricLight", label: "Luz Volumétrica" },
  { key: "metallicReflections", label: "Reflexos Metálicos" },
  { key: "clouds", label: "Nuvens Parallax" },
  { key: "fabricMotion", label: "Movimento de Tecidos (Mesh)" },
  { key: "animatedGradients", label: "Gradientes Animados" },
  { key: "shadows", label: "Sombras Dinâmicas" },
  { key: "parallax", label: "Parallax de Profundidade" },
] as const;

export function evaluateLightingSnapshot(
  mode: LightingMode,
  materialGoldMix: number,
): LightingSnapshot {
  const goldClamp = Math.max(0, Math.min(1, materialGoldMix));
  if (mode === "golden_forge") {
    return {
      goldBackdropAlpha: Math.max(0.88, goldClamp),
      skyTintHex: 0xfef08a,
      rayColorHex: 0xfacc15,
      gradientAlpha: 0.32,
      label: LIGHTING_MODE_LABELS[mode],
    };
  }
  if (mode === "twilight_mist") {
    return {
      goldBackdropAlpha: goldClamp * 0.45,
      skyTintHex: 0x67e8f9,
      rayColorHex: 0x38bdf8,
      gradientAlpha: 0.28,
      label: LIGHTING_MODE_LABELS[mode],
    };
  }
  return {
    goldBackdropAlpha: goldClamp * 0.92,
    skyTintHex: goldClamp > 0.4 ? 0xfde68a : 0x6ee7b7,
    rayColorHex: goldClamp > 0.4 ? 0xfbbf24 : 0x34d399,
    gradientAlpha: 0.2 + goldClamp * 0.14,
    label: LIGHTING_MODE_LABELS[mode],
  };
}
