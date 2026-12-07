import type { Container as PixiContainer, Texture as PixiTexture } from "pixi.js";
import {
  evaluateCinematicSequence14d51,
  evaluateRabbitFrame,
  type RabbitAnimationState,
  type RabbitRigPose,
} from "@/lib/jade-hare-14d4/rabbit-rig";

export interface HareRigTextures {
  readonly torsoTex: PixiTexture;
  readonly headTex: PixiTexture;
  readonly earLeftTex: PixiTexture;
  readonly earRightTex: PixiTexture;
  readonly armLeftTex: PixiTexture;
  readonly armRightTex: PixiTexture;
  readonly skateTex: PixiTexture;
  readonly goldPoseTex: PixiTexture;
  readonly leapPoseTex: PixiTexture;
}

export interface HareRigHandle {
  update: (params: {
    dtSec: number;
    elapsedSec: number;
    isSpinning: boolean;
    isRevealed: boolean;
    won: boolean;
    cinematicProgress: number | null;
    overrideState?: RabbitAnimationState;
    overrideFrame?: number;
    reducedMotion: boolean;
  }) => { pose: RabbitRigPose; cinematic: ReturnType<typeof evaluateCinematicSequence14d51> };
}

/**
 * Monta o esqueleto 2D hierárquico completo da Lebre de Jade com articulação
 * independente de orelhas esquerda/direita, hover-skate, membros e destaque cinematográfico 14D.5.1.
 */
export function mountHareTopRig(
  PIXI: typeof import("pixi.js"),
  topContainer: PixiContainer,
  foregroundContainer: PixiContainer,
  textures: HareRigTextures,
): HareRigHandle {
  const {
    torsoTex,
    headTex,
    earLeftTex,
    earRightTex,
    armLeftTex,
    armRightTex,
    skateTex,
    goldPoseTex,
    leapPoseTex,
  } = textures;

  const rigRoot = new PIXI.Container();
  rigRoot.position.set(216, 212);
  rigRoot.scale.set(0.56);

  const skatePivot = new PIXI.Container();
  skatePivot.position.set(0, 12);
  const skateSprite = new PIXI.Sprite(skateTex);
  skateSprite.anchor.set(0.5, 0.5);
  skateSprite.scale.set(240 / Math.max(1, skateTex.width));
  skatePivot.addChild(skateSprite);

  const torsoGroup = new PIXI.Container();

  const armLeftPivot = new PIXI.Container();
  armLeftPivot.position.set(-64, -76);
  const armLeftSprite = new PIXI.Sprite(armLeftTex);
  armLeftSprite.anchor.set(0.76, 0.8);
  armLeftSprite.scale.set(164 / Math.max(1, armLeftTex.height));
  armLeftPivot.addChild(armLeftSprite);

  const armRightPivot = new PIXI.Container();
  armRightPivot.position.set(64, -74);
  const armRightSprite = new PIXI.Sprite(armRightTex);
  armRightSprite.anchor.set(0.24, 0.8);
  armRightSprite.scale.set(158 / Math.max(1, armRightTex.height));
  armRightPivot.addChild(armRightSprite);

  const torsoSprite = new PIXI.Sprite(torsoTex);
  torsoSprite.anchor.set(0.5, 0.92);
  torsoSprite.scale.set(168 / Math.max(1, torsoTex.height));

  // Cabeça + 2 orelhas independentes com pivôs na base craniana
  const headGroup = new PIXI.Container();
  headGroup.position.set(0, -148);

  const earLeftPivot = new PIXI.Container();
  earLeftPivot.position.set(-28, -56);
  const earLeftSprite = new PIXI.Sprite(earLeftTex);
  earLeftSprite.anchor.set(0.5, 0.92);
  earLeftSprite.scale.set(96 / Math.max(1, earLeftTex.height));
  earLeftPivot.addChild(earLeftSprite);

  const earRightPivot = new PIXI.Container();
  earRightPivot.position.set(28, -56);
  const earRightSprite = new PIXI.Sprite(earRightTex);
  earRightSprite.anchor.set(0.5, 0.92);
  earRightSprite.scale.set(96 / Math.max(1, earRightTex.height));
  earRightPivot.addChild(earRightSprite);

  const headSprite = new PIXI.Sprite(headTex);
  headSprite.anchor.set(0.5, 0.5);
  headSprite.scale.set(148 / Math.max(1, headTex.height));

  // Olhos esmeralda e pálpebras alinhadas às coordenadas verificadas em hare-head.png (-25.8,+1) e (+25.1,+1)
  const leftPupil = new PIXI.Graphics().circle(0, 0, 3.6).fill({ color: 0x34d399, alpha: 0.72 });
  const rightPupil = new PIXI.Graphics().circle(0, 0, 3.6).fill({ color: 0x34d399, alpha: 0.72 });
  leftPupil.blendMode = "add";
  rightPupil.blendMode = "add";
  leftPupil.position.set(-26, 1);
  rightPupil.position.set(25, 1);

  const leftLid = new PIXI.Graphics().ellipse(0, 0, 12, 9.5).fill(0xf1f5f9);
  const rightLid = new PIXI.Graphics().ellipse(0, 0, 12, 9.5).fill(0xf1f5f9);
  leftLid.position.set(-26, 1);
  rightLid.position.set(25, 1);
  leftLid.scale.y = 0;
  rightLid.scale.y = 0;

  headGroup.addChild(earLeftPivot, earRightPivot, headSprite, leftPupil, rightPupil, leftLid, rightLid);
  torsoGroup.addChild(armLeftPivot, armRightPivot, torsoSprite, headGroup);
  rigRoot.addChild(skatePivot, torsoGroup);
  topContainer.addChild(rigRoot);

  // Transformação 24k Dourada no topo com máscara vertical progressiva
  const goldSprite = new PIXI.Sprite(goldPoseTex);
  goldSprite.anchor.set(0.5, 0.88);
  goldSprite.position.set(0, 8);
  goldSprite.scale.set(276 / Math.max(1, goldPoseTex.height));
  const goldMask = new PIXI.Graphics().rect(-220, 60, 440, 0).fill(0xffffff);
  goldSprite.mask = goldMask;
  rigRoot.addChild(goldMask, goldSprite);

  const specularRibbon = new PIXI.Graphics().rect(-180, -6, 360, 12).fill({ color: 0xfef08a, alpha: 0.82 });
  specularRibbon.blendMode = "add";
  specularRibbon.alpha = 0;
  rigRoot.addChild(specularRibbon);

  // Camada de destaque frontal (14D.5.1) mantendo os cilindros 3-4-3 visíveis atrás!
  const fgGroup = new PIXI.Container();
  fgGroup.position.set(216, 206);
  const fgLeap = new PIXI.Sprite(leapPoseTex);
  fgLeap.anchor.set(0.5, 0.72);
  fgLeap.scale.set(214 / Math.max(1, leapPoseTex.height));
  const fgGold = new PIXI.Sprite(goldPoseTex);
  fgGold.anchor.set(0.5, 0.72);
  fgGold.scale.set(214 / Math.max(1, goldPoseTex.height));
  fgGroup.addChild(fgLeap, fgGold);
  fgGroup.alpha = 0;
  foregroundContainer.addChild(fgGroup);

  let stateFrame = 0;
  let prevState: RabbitAnimationState = "RABBIT_IDLE";
  let currentGold = 0;

  return {
    update({ dtSec, elapsedSec, isSpinning, isRevealed, won, cinematicProgress, overrideState, overrideFrame, reducedMotion }) {
      const cinematic = evaluateCinematicSequence14d51(cinematicProgress ?? 0);

      let targetState: RabbitAnimationState;
      if (overrideState) {
        targetState = overrideState;
      } else if (cinematic.active) {
        targetState = "RABBIT_TRANSFORMATION";
      } else if (isSpinning) {
        targetState = "RABBIT_ARM_GESTURE";
      } else if (isRevealed && won) {
        targetState = "RABBIT_TRANSFORMATION";
      } else if (currentGold > 0.04) {
        targetState = "RABBIT_RETURN";
      } else {
        const slot = Math.floor(elapsedSec / 3.2) % 4;
        targetState =
          slot === 1 ? "RABBIT_BLINK" : slot === 2 ? "RABBIT_EAR_MOVEMENT" : slot === 3 ? "RABBIT_LOOK_LEFT" : "RABBIT_BREATHING";
      }

      if (targetState !== prevState) {
        prevState = targetState;
        stateFrame = targetState === "RABBIT_TRANSFORMATION" ? 30 : 0;
      } else {
        stateFrame += reducedMotion ? 0 : Math.max(1, Math.round(dtSec * 60));
      }

      const evalFrame = overrideFrame !== undefined ? overrideFrame : reducedMotion ? 90 : stateFrame;
      const pose = evaluateRabbitFrame(targetState, evalFrame);

      torsoGroup.position.set(0, pose.bodyY);
      torsoGroup.scale.set(pose.bodyScaleX, pose.bodyScaleY);
      skatePivot.position.y = 12 + pose.skateY;
      skatePivot.rotation = pose.skateTilt;

      headGroup.position.set(pose.headX, -148 + pose.headY);
      headGroup.rotation = pose.headRot;
      earLeftPivot.rotation = pose.leftEarRot;
      earLeftPivot.scale.y = pose.leftEarFlex;
      earRightPivot.rotation = pose.rightEarRot;
      earRightPivot.scale.y = pose.rightEarFlex;

      const scanX = isSpinning && !reducedMotion ? Math.sin(elapsedSec * 5) * 3.0 : pose.gazeX * 0.35;
      const scanY = isSpinning ? 2.2 : pose.gazeY * 0.35;
      leftPupil.position.set(-26 + scanX, 1 + scanY);
      rightPupil.position.set(25 + scanX, 1 + scanY);
      leftLid.scale.y = pose.eyelidClose;
      rightLid.scale.y = pose.eyelidClose;

      armLeftPivot.rotation = pose.leftArmRot - (isSpinning && !reducedMotion ? Math.sin(elapsedSec * 7) * 0.16 : 0);
      armLeftPivot.position.y = -76 + pose.leftArmY;
      armRightPivot.rotation = pose.rightArmRot + (isSpinning && !reducedMotion ? Math.cos(elapsedSec * 7) * 0.14 : 0);
      armRightPivot.position.y = -74 + pose.rightArmY;

      const rawGold =
        targetState === "RABBIT_TRANSFORMATION"
          ? pose.goldMix
          : targetState === "RABBIT_RETURN"
            ? Math.min(currentGold, pose.goldMix)
            : 0;
      currentGold = cinematic.active ? Math.max(rawGold, cinematic.goldMix) : rawGold;

      const revealH = currentGold * 320;
      goldMask.clear().rect(-220, 44 - revealH, 440, revealH + 10).fill(0xffffff);
      goldSprite.alpha = currentGold > 0.01 ? 1 : 0;
      torsoGroup.alpha = 1 - Math.max(0, currentGold - 0.5) * 0.9;

      if (pose.specularSweep > 0 && pose.specularSweep < 0.99) {
        specularRibbon.alpha = Math.sin(pose.specularSweep * Math.PI) * 0.85;
        specularRibbon.position.y = 44 - revealH;
      } else {
        specularRibbon.alpha = 0;
      }

      // Destaque em primeiro plano na sequência cinematográfica 14D.5.1 (cilindros permanecem visíveis atrás)
      if (cinematic.active) {
        const fgMix = Math.min(1, cinematic.foregroundScaleBoost * 5.2);
        rigRoot.alpha = Math.max(0, 1 - fgMix * 1.15);
        fgGroup.alpha = fgMix;
        fgGroup.position.set(216, 206 + cinematic.foregroundScaleBoost * 150);
        fgGroup.scale.set(0.84 + cinematic.foregroundScaleBoost * 1.45);
        fgGold.alpha = currentGold;
        fgLeap.alpha = 1 - currentGold * 0.85;
      } else {
        rigRoot.alpha = 1;
        fgGroup.alpha = 0;
      }

      return { pose, cinematic };
    },
  };
}
