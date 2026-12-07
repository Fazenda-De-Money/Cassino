export type CharacterAnimationState =
  | "CHARACTER_IDLE"
  | "CHARACTER_BREATHING"
  | "CHARACTER_BLINK"
  | "CHARACTER_LOOK"
  | "CHARACTER_GESTURE"
  | "CHARACTER_TRANSFORMATION"
  | "CHARACTER_RETURN";

export interface CharacterStateSpec {
  readonly id: CharacterAnimationState;
  readonly label: string;
  readonly description: string;
  readonly durationFrames: number;
  readonly loop: boolean;
}

export const CHARACTER_ANIMATION_STATES: readonly CharacterStateSpec[] = [
  {
    id: "CHARACTER_IDLE",
    label: "Repouso (Idle)",
    description: "Postura estável com micro-oscilação contínua e flutuação do prisma.",
    durationFrames: 180,
    loop: true,
  },
  {
    id: "CHARACTER_BREATHING",
    label: "Respiração",
    description: "Expansão torácica rítmica sincronizada com ombros e braços.",
    durationFrames: 150,
    loop: true,
  },
  {
    id: "CHARACTER_BLINK",
    label: "Piscar (Blink)",
    description: "Fechamento e abertura suave das pálpebras sobre os olhos luminosos.",
    durationFrames: 90,
    loop: true,
  },
  {
    id: "CHARACTER_LOOK",
    label: "Olhar (Look)",
    description: "Rotação independente de cabeça e varredura ocular esquerda/direita.",
    durationFrames: 150,
    loop: true,
  },
  {
    id: "CHARACTER_GESTURE",
    label: "Gesto Corporal",
    description: "Articulação assimétrica de braço direito (prisma) e braço esquerdo.",
    durationFrames: 120,
    loop: true,
  },
  {
    id: "CHARACTER_TRANSFORMATION",
    label: "Transformação Ouro",
    description: "Transição progressiva de material (Obsidiana -> Ouro Forjado) e pose triunfante.",
    durationFrames: 150,
    loop: false,
  },
  {
    id: "CHARACTER_RETURN",
    label: "Retorno ao Inicial",
    description: "Reversão suave da armadura dourada e pose até o repouso original.",
    durationFrames: 120,
    loop: false,
  },
] as const;

export interface RigBonePose {
  readonly state: CharacterAnimationState;
  readonly normalizedT: number;
  readonly torsoY: number;
  readonly torsoScaleX: number;
  readonly torsoScaleY: number;
  readonly headRot: number;
  readonly headX: number;
  readonly headY: number;
  readonly leftArmRot: number;
  readonly leftArmY: number;
  readonly rightArmRot: number;
  readonly rightArmY: number;
  readonly eyelidClose: number;
  readonly gazeX: number;
  readonly gazeY: number;
  readonly crystalFloatY: number;
  readonly crystalScale: number;
  readonly materialGoldMix: number;
  readonly poseTransformMix: number;
  readonly specularSweep: number;
  readonly auraIntensity: number;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / Math.max(1e-5, edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

export function getCharacterStateSpec(state: CharacterAnimationState): CharacterStateSpec {
  return CHARACTER_ANIMATION_STATES.find((s) => s.id === state) ?? CHARACTER_ANIMATION_STATES[0]!;
}

/**
 * Avalia deterministicamente todos os canais do esqueleto 2D e mistura de material
 * para um determinado estado e índice de quadro (60fps), permitindo pausa e scrubber quadro a quadro.
 */
export function evaluateCharacterFrame(
  state: CharacterAnimationState,
  frameIndex: number,
): RigBonePose {
  const spec = getCharacterStateSpec(state);
  const clamped = spec.loop
    ? ((frameIndex % spec.durationFrames) + spec.durationFrames) % spec.durationFrames
    : Math.max(0, Math.min(spec.durationFrames, frameIndex));
  const u = clamped / spec.durationFrames;
  const tau = u * Math.PI * 2;

  // Base sutil presente em repouso
  let torsoY = Math.sin(tau) * 2.2;
  let torsoScaleX = 1 - Math.sin(tau) * 0.008;
  let torsoScaleY = 1 + Math.sin(tau) * 0.012;
  let headRot = Math.sin(tau * 0.5) * 0.025;
  let headX = 0;
  let headY = Math.sin(tau - 0.5) * 1.4;
  let leftArmRot = Math.sin(tau) * 0.03;
  let leftArmY = Math.sin(tau) * 1.6;
  let rightArmRot = -Math.sin(tau + 0.4) * 0.035;
  let rightArmY = Math.sin(tau + 0.4) * 1.8;
  let eyelidClose = 0;
  let gazeX = 0;
  let gazeY = 0;
  let crystalFloatY = Math.sin(tau * 2) * 3.5;
  let crystalScale = 1 + Math.sin(tau * 2) * 0.04;
  let materialGoldMix = 0;
  let poseTransformMix = 0;
  let specularSweep = 0;
  let auraIntensity = 0.22;

  switch (state) {
    case "CHARACTER_BREATHING": {
      const b = Math.sin(tau * 2);
      torsoY = b * 4.5;
      torsoScaleX = 1 - b * 0.024;
      torsoScaleY = 1 + b * 0.034;
      leftArmRot = b * 0.07;
      rightArmRot = -b * 0.08;
      leftArmY = -b * 3.2;
      rightArmY = -b * 3.8;
      headY = -b * 2.2;
      auraIntensity = 0.28 + 0.1 * Math.abs(b);
      break;
    }
    case "CHARACTER_BLINK": {
      // Dois piscares nítidos ao longo do ciclo de 90 quadros (frames ~18 e ~58)
      const p1 = Math.max(0, 1 - Math.abs(u - 0.22) / 0.08);
      const p2 = Math.max(0, 1 - Math.abs(u - 0.68) / 0.07);
      eyelidClose = Math.min(1, smoothstep(0, 1, Math.max(p1, p2)));
      headRot = Math.sin(tau) * 0.03 + eyelidClose * 0.03;
      break;
    }
    case "CHARACTER_LOOK": {
      // Olha esquerda (-1), depois direita (+1), depois centro
      const wave = Math.sin(tau);
      gazeX = wave * 7.5;
      gazeY = Math.cos(tau * 2) * 1.4 - 0.6;
      headRot = wave * 0.11;
      headX = wave * 4.5;
      rightArmRot = -wave * 0.05;
      break;
    }
    case "CHARACTER_GESTURE": {
      const lift = Math.sin(Math.min(1, u * 1.15) * Math.PI);
      torsoY = -lift * 5.5;
      rightArmRot = -lift * 0.28;
      rightArmY = -lift * 11;
      leftArmRot = lift * 0.16;
      leftArmY = -lift * 4;
      headRot = -lift * 0.06;
      crystalFloatY = -lift * 12 + Math.sin(tau * 3) * 3;
      crystalScale = 1 + lift * 0.22;
      auraIntensity = 0.35 + lift * 0.45;
      break;
    }
    case "CHARACTER_TRANSFORMATION": {
      const prep = smoothstep(0.04, 0.28, u);
      const morph = smoothstep(0.22, 0.78, u);
      const settle = smoothstep(0.76, 1.0, u);
      torsoY = -prep * 6 - morph * 8;
      rightArmRot = -prep * 0.22 - morph * 0.16;
      leftArmRot = prep * 0.2 + morph * 0.14;
      headRot = Math.sin(u * Math.PI * 2) * 0.05 * (1 - settle);
      materialGoldMix = morph;
      poseTransformMix = smoothstep(0.28, 0.84, u);
      specularSweep = smoothstep(0.32, 0.96, u);
      auraIntensity = 0.25 + morph * 0.75;
      crystalScale = 1 + prep * 0.25;
      break;
    }
    case "CHARACTER_RETURN": {
      const rev = 1 - smoothstep(0.08, 0.85, u);
      materialGoldMix = rev;
      poseTransformMix = 1 - smoothstep(0.05, 0.72, u);
      torsoY = -rev * 10;
      rightArmRot = -rev * 0.18;
      leftArmRot = rev * 0.15;
      specularSweep = (1 - u) * 0.4;
      auraIntensity = 0.2 + rev * 0.55;
      break;
    }
    default:
      break;
  }

  return {
    state,
    normalizedT: Number(u.toFixed(4)),
    torsoY: Number(torsoY.toFixed(2)),
    torsoScaleX: Number(torsoScaleX.toFixed(4)),
    torsoScaleY: Number(torsoScaleY.toFixed(4)),
    headRot: Number(headRot.toFixed(4)),
    headX: Number(headX.toFixed(2)),
    headY: Number(headY.toFixed(2)),
    leftArmRot: Number(leftArmRot.toFixed(4)),
    leftArmY: Number(leftArmY.toFixed(2)),
    rightArmRot: Number(rightArmRot.toFixed(4)),
    rightArmY: Number(rightArmY.toFixed(2)),
    eyelidClose: Number(eyelidClose.toFixed(3)),
    gazeX: Number(gazeX.toFixed(2)),
    gazeY: Number(gazeY.toFixed(2)),
    crystalFloatY: Number(crystalFloatY.toFixed(2)),
    crystalScale: Number(crystalScale.toFixed(3)),
    materialGoldMix: Number(materialGoldMix.toFixed(3)),
    poseTransformMix: Number(poseTransformMix.toFixed(3)),
    specularSweep: Number(specularSweep.toFixed(3)),
    auraIntensity: Number(auraIntensity.toFixed(3)),
  };
}

export interface CharacterArchetypeSpec {
  readonly id: string;
  readonly title: string;
  readonly stagePlacement: "lower_stage" | "top_arch";
  readonly primaryMaterial: string;
  readonly transformedMaterial: string;
  readonly implementedInLab: boolean;
}

export const CHARACTER_ARCHETYPES: readonly CharacterArchetypeSpec[] = [
  { id: "obsidian-bull", title: "Touro Obsidiana", stagePlacement: "lower_stage", primaryMaterial: "Obsidiana & Bronze", transformedMaterial: "Ouro 24k Forjado", implementedInLab: true },
  { id: "tiger", title: "Lince Esmeralda (14D.3)", stagePlacement: "top_arch", primaryMaterial: "Pelo Âmbar & Jade", transformedMaterial: "Ouro Solar 24k", implementedInLab: true },
  { id: "rabbit", title: "Lebre de Jade (14D.4)", stagePlacement: "top_arch", primaryMaterial: "Porcelana Jade", transformedMaterial: "Ouro Urbano 24k", implementedInLab: true },
  { id: "mouse", title: "Armino Dourado", stagePlacement: "lower_stage", primaryMaterial: "Veludo Rubi & Bronze", transformedMaterial: "Ouro Imperial", implementedInLab: false },
  { id: "dragon", title: "Dragão de Jade", stagePlacement: "lower_stage", primaryMaterial: "Escama Jade", transformedMaterial: "Estrela Dourada", implementedInLab: false },
  { id: "snake", title: "Serpente Esmeralda", stagePlacement: "top_arch", primaryMaterial: "Obsidiana Néon", transformedMaterial: "Platina & Ouro", implementedInLab: false },
  { id: "cat", title: "Gato da Fortuna", stagePlacement: "top_arch", primaryMaterial: "Cerâmica Branca", transformedMaterial: "Laca Dourada", implementedInLab: false },
  { id: "jaguar", title: "Jaguar Esmeralda", stagePlacement: "lower_stage", primaryMaterial: "Pedra Maia & Esmeralda", transformedMaterial: "Ouro Solar", implementedInLab: false },
  { id: "monkey", title: "Guardião Macaco", stagePlacement: "top_arch", primaryMaterial: "Bronze & Jade", transformedMaterial: "Ouro Celestial", implementedInLab: false },
] as const;
