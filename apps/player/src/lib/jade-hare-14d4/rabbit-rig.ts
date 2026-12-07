export type RabbitAnimationState =
  | "RABBIT_IDLE"
  | "RABBIT_BREATHING"
  | "RABBIT_BLINK"
  | "RABBIT_EAR_MOVEMENT"
  | "RABBIT_LOOK_LEFT"
  | "RABBIT_LOOK_RIGHT"
  | "RABBIT_HEAD_MOVEMENT"
  | "RABBIT_ARM_GESTURE"
  | "RABBIT_BODY_MOVEMENT"
  | "RABBIT_ACCESSORY_MOVEMENT"
  | "RABBIT_TRANSFORMATION"
  | "RABBIT_RETURN";

export interface RabbitStateSpec {
  readonly id: RabbitAnimationState;
  readonly label: string;
  readonly provenance: "OBSERVED" | "ORIGINAL_IMPLEMENTATION";
  readonly durationFrames: number;
  readonly loop: boolean;
}

export const RABBIT_ANIMATION_STATES: readonly RabbitStateSpec[] = [
  { id: "RABBIT_IDLE", label: "Repouso (Idle)", provenance: "OBSERVED", durationFrames: 180, loop: true },
  { id: "RABBIT_BREATHING", label: "Respiração", provenance: "OBSERVED", durationFrames: 150, loop: true },
  { id: "RABBIT_BLINK", label: "Piscadas", provenance: "OBSERVED", durationFrames: 90, loop: true },
  { id: "RABBIT_EAR_MOVEMENT", label: "Orelhas Independentes", provenance: "ORIGINAL_IMPLEMENTATION", durationFrames: 120, loop: true },
  { id: "RABBIT_LOOK_LEFT", label: "Olhar à Esquerda", provenance: "ORIGINAL_IMPLEMENTATION", durationFrames: 120, loop: false },
  { id: "RABBIT_LOOK_RIGHT", label: "Olhar à Direita", provenance: "ORIGINAL_IMPLEMENTATION", durationFrames: 120, loop: false },
  { id: "RABBIT_HEAD_MOVEMENT", label: "Movimento da Cabeça", provenance: "OBSERVED", durationFrames: 140, loop: true },
  { id: "RABBIT_ARM_GESTURE", label: "Movimento dos Braços", provenance: "OBSERVED", durationFrames: 120, loop: true },
  { id: "RABBIT_BODY_MOVEMENT", label: "Movimento Corporal", provenance: "OBSERVED", durationFrames: 120, loop: true },
  { id: "RABBIT_ACCESSORY_MOVEMENT", label: "Skate e Acessórios", provenance: "ORIGINAL_IMPLEMENTATION", durationFrames: 120, loop: true },
  { id: "RABBIT_TRANSFORMATION", label: "Transformação Dourada", provenance: "OBSERVED", durationFrames: 150, loop: false },
  { id: "RABBIT_RETURN", label: "Retorno ao Inicial", provenance: "ORIGINAL_IMPLEMENTATION", durationFrames: 120, loop: false },
] as const;

export interface RabbitRigPose {
  readonly state: RabbitAnimationState;
  readonly normalizedT: number;
  readonly bodyY: number;
  readonly bodyScaleX: number;
  readonly bodyScaleY: number;
  readonly headRot: number;
  readonly headX: number;
  readonly headY: number;
  readonly leftEarRot: number;
  readonly rightEarRot: number;
  readonly leftEarFlex: number;
  readonly rightEarFlex: number;
  readonly leftArmRot: number;
  readonly rightArmRot: number;
  readonly leftArmY: number;
  readonly rightArmY: number;
  readonly eyelidClose: number;
  readonly gazeX: number;
  readonly gazeY: number;
  readonly skateY: number;
  readonly skateTilt: number;
  readonly goldMix: number;
  readonly foregroundLift: number;
  readonly specularSweep: number;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / Math.max(1e-5, e1 - e0)));
  return t * t * (3 - 2 * t);
}

export function getRabbitStateSpec(state: RabbitAnimationState): RabbitStateSpec {
  return RABBIT_ANIMATION_STATES.find((s) => s.id === state) ?? RABBIT_ANIMATION_STATES[0]!;
}

/**
 * Avalia os 12 estados independentes e física secundária de inércia das orelhas da Lebre de Jade.
 */
export function evaluateRabbitFrame(state: RabbitAnimationState, frameIndex: number): RabbitRigPose {
  const spec = getRabbitStateSpec(state);
  const clamped = spec.loop
    ? ((frameIndex % spec.durationFrames) + spec.durationFrames) % spec.durationFrames
    : Math.max(0, Math.min(spec.durationFrames, frameIndex));
  const u = clamped / spec.durationFrames;
  const tau = u * Math.PI * 2;

  let bodyY = Math.sin(tau) * 2.2;
  let bodyScaleX = 1 - Math.sin(tau) * 0.008;
  let bodyScaleY = 1 + Math.sin(tau) * 0.012;
  let headRot = Math.sin(tau * 0.5) * 0.024;
  let headX = 0;
  let headY = Math.sin(tau - 0.5) * 1.3;
  // Orelhas possuem inclinação base assimétrica suave + retardo de inércia
  let leftEarRot = -0.22 - headRot * 0.45 + Math.sin(tau - 0.8) * 0.05;
  let rightEarRot = 0.22 - headRot * 0.45 - Math.sin(tau - 0.5) * 0.045;
  let leftEarFlex = 1 + Math.sin(tau - 0.9) * 0.02;
  let rightEarFlex = 1 + Math.sin(tau - 0.6) * 0.02;
  let leftArmRot = Math.sin(tau) * 0.04;
  let rightArmRot = -Math.sin(tau + 0.35) * 0.04;
  let leftArmY = Math.sin(tau) * 1.5;
  let rightArmY = Math.sin(tau + 0.35) * 1.5;
  let eyelidClose = 0;
  let gazeX = 0;
  let gazeY = 0;
  let skateY = Math.sin(tau) * 3.2;
  let skateTilt = Math.sin(tau) * 0.03;
  let goldMix = 0;
  let foregroundLift = 0;
  let specularSweep = 0;

  switch (state) {
    case "RABBIT_BREATHING": {
      const b = Math.sin(tau * 2);
      bodyY = b * 4.5;
      bodyScaleX = 1 - b * 0.024;
      bodyScaleY = 1 + b * 0.034;
      leftArmRot = b * 0.08;
      rightArmRot = -b * 0.08;
      leftEarRot = -0.22 - b * 0.06;
      rightEarRot = 0.22 + b * 0.06;
      break;
    }
    case "RABBIT_BLINK": {
      const p1 = Math.max(0, 1 - Math.abs(u - 0.22) / 0.08);
      const p2 = Math.max(0, 1 - Math.abs(u - 0.68) / 0.07);
      eyelidClose = Math.min(1, smoothstep(0, 1, Math.max(p1, p2)));
      leftEarRot = -0.22 - eyelidClose * 0.06;
      rightEarRot = 0.22 + eyelidClose * 0.06;
      break;
    }
    case "RABBIT_EAR_MOVEMENT": {
      const w1 = Math.sin(tau);
      const w2 = Math.sin(tau * 2 - 0.45);
      leftEarRot = -0.22 - Math.abs(w1) * 0.28 + w2 * 0.1;
      rightEarRot = 0.22 + w1 * 0.32 - w2 * 0.08;
      leftEarFlex = 1 - Math.abs(w1) * 0.07;
      rightEarFlex = 1 + w1 * 0.06;
      headRot = w1 * 0.04;
      break;
    }
    case "RABBIT_LOOK_LEFT": {
      const env = Math.sin(u * Math.PI);
      headRot = -env * 0.14;
      headX = -env * 6;
      gazeX = -env * 6.5;
      // Inércia das orelhas acompanha atrasada no sentido oposto
      leftEarRot = -0.22 + env * 0.18;
      rightEarRot = 0.22 + env * 0.14;
      break;
    }
    case "RABBIT_LOOK_RIGHT": {
      const env = Math.sin(u * Math.PI);
      headRot = env * 0.14;
      headX = env * 6;
      gazeX = env * 6.5;
      leftEarRot = -0.22 - env * 0.14;
      rightEarRot = 0.22 - env * 0.18;
      break;
    }
    case "RABBIT_HEAD_MOVEMENT": {
      headRot = Math.sin(tau) * 0.12;
      headY = Math.cos(tau * 2) * 3.5;
      gazeY = 2.4 + Math.sin(tau * 2) * 1.8;
      leftEarRot = -0.22 - Math.sin(tau - 0.35) * 0.16;
      rightEarRot = 0.22 - Math.sin(tau - 0.35) * 0.16;
      break;
    }
    case "RABBIT_ARM_GESTURE": {
      const lift = Math.sin(Math.min(1, u * 1.15) * Math.PI);
      leftArmRot = -lift * 0.38;
      rightArmRot = lift * 0.36;
      leftArmY = -lift * 12;
      rightArmY = -lift * 12;
      leftEarRot = -0.22 - lift * 0.12;
      rightEarRot = 0.22 + lift * 0.12;
      break;
    }
    case "RABBIT_BODY_MOVEMENT": {
      const hop = Math.sin(tau);
      bodyY = -Math.abs(hop) * 10;
      skateY = bodyY * 0.85;
      skateTilt = hop * 0.1;
      headRot = hop * 0.08;
      leftEarRot = -0.22 - hop * 0.15;
      rightEarRot = 0.22 + hop * 0.15;
      break;
    }
    case "RABBIT_ACCESSORY_MOVEMENT": {
      skateY = Math.sin(tau * 2) * 8;
      skateTilt = Math.sin(tau) * 0.22;
      bodyY = skateY * 0.65;
      leftArmRot = Math.sin(tau) * 0.22;
      rightArmRot = Math.sin(tau) * 0.22;
      leftEarRot = -0.22 - Math.cos(tau) * 0.14;
      rightEarRot = 0.22 - Math.cos(tau) * 0.14;
      break;
    }
    case "RABBIT_TRANSFORMATION": {
      const prep = smoothstep(0.05, 0.26, u);
      const morph = smoothstep(0.18, 0.72, u);
      bodyY = -prep * 6 - morph * 8;
      foregroundLift = morph;
      goldMix = morph;
      specularSweep = smoothstep(0.24, 0.96, u);
      leftArmRot = -morph * 0.35;
      rightArmRot = morph * 0.35;
      leftEarRot = -0.22 - morph * 0.14;
      rightEarRot = 0.22 + morph * 0.14;
      break;
    }
    case "RABBIT_RETURN": {
      const rev = 1 - smoothstep(0.08, 0.84, u);
      goldMix = rev;
      foregroundLift = rev;
      bodyY = -rev * 8;
      specularSweep = (1 - u) * 0.4;
      leftEarRot = -0.22 - rev * 0.1;
      rightEarRot = 0.22 + rev * 0.1;
      break;
    }
    default:
      break;
  }

  return {
    state,
    normalizedT: Number(u.toFixed(4)),
    bodyY: Number(bodyY.toFixed(2)),
    bodyScaleX: Number(bodyScaleX.toFixed(4)),
    bodyScaleY: Number(bodyScaleY.toFixed(4)),
    headRot: Number(headRot.toFixed(4)),
    headX: Number(headX.toFixed(2)),
    headY: Number(headY.toFixed(2)),
    leftEarRot: Number(leftEarRot.toFixed(4)),
    rightEarRot: Number(rightEarRot.toFixed(4)),
    leftEarFlex: Number(leftEarFlex.toFixed(4)),
    rightEarFlex: Number(rightEarFlex.toFixed(4)),
    leftArmRot: Number(leftArmRot.toFixed(4)),
    rightArmRot: Number(rightArmRot.toFixed(4)),
    leftArmY: Number(leftArmY.toFixed(2)),
    rightArmY: Number(rightArmY.toFixed(2)),
    eyelidClose: Number(eyelidClose.toFixed(3)),
    gazeX: Number(gazeX.toFixed(2)),
    gazeY: Number(gazeY.toFixed(2)),
    skateY: Number(skateY.toFixed(2)),
    skateTilt: Number(skateTilt.toFixed(4)),
    goldMix: Number(goldMix.toFixed(3)),
    foregroundLift: Number(foregroundLift.toFixed(3)),
    specularSweep: Number(specularSweep.toFixed(3)),
  };
}

export interface CinematicSequenceFrame14d51 {
  readonly active: boolean;
  readonly progress: number;
  readonly goldMix: number;
  readonly frameShimmer: number;
  readonly symbolContourAlpha: number;
  readonly volumetricIntensity: number;
  readonly foregroundScaleBoost: number;
  readonly counterOpacity: number;
}

/**
 * Curva constante e independente de valores para a sequência cinematográfica integrada 14D.5.1.
 */
export function evaluateCinematicSequence14d51(tNorm: number): CinematicSequenceFrame14d51 {
  const t = Math.max(0, Math.min(1, tNorm));
  const rampUp = smoothstep(0.0, 0.25, t);
  const settleOut = 1 - smoothstep(0.82, 1.0, t);
  const envelope = rampUp * settleOut;
  return {
    active: t > 0 && t < 1,
    progress: Number(t.toFixed(4)),
    goldMix: Number(smoothstep(0.12, 0.58, t) * settleOut + (t >= 0.58 && t <= 0.82 ? 0 : 0)),
    frameShimmer: Number(t.toFixed(4)),
    symbolContourAlpha: Number((0.2 + 0.8 * envelope).toFixed(3)),
    volumetricIntensity: Number((0.25 + 0.75 * envelope).toFixed(3)),
    foregroundScaleBoost: Number((envelope * 0.22).toFixed(4)),
    counterOpacity: Number(smoothstep(0.18, 0.34, t) * (1 - smoothstep(0.88, 1.0, t))),
  };
}
