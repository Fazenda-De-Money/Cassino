import type { Container as PixiContainer, Texture as PixiTexture } from "pixi.js";
import {
  evaluateCharacterFrame,
  type CharacterAnimationState,
} from "@/lib/animation-lab-14d2/character-rig";

export interface LynxTopRigTextures {
  readonly torsoTex: PixiTexture;
  readonly headTex: PixiTexture;
  readonly armScrollTex: PixiTexture;
  readonly armPawTex: PixiTexture;
  readonly solarLynxTex: PixiTexture;
}

export interface LynxTopRigHandle {
  update: (params: {
    dtSec: number;
    elapsedSec: number;
    isSpinning: boolean;
    isRevealed: boolean;
    won: boolean;
    reducedMotion: boolean;
  }) => { rigState: CharacterAnimationState; goldReveal: number };
}

/**
 * Monta e atualiza o esqueleto 2D articulado do Guardião Lince posicionado no topo
 * acima da grade simétrica 3×3, reutilizando `evaluateCharacterFrame` da Missão 14D.2.
 */
export function mountLynxTopRig(
  PIXI: typeof import("pixi.js"),
  stage: PixiContainer,
  textures: LynxTopRigTextures,
): LynxTopRigHandle {
  const { torsoTex, headTex, armScrollTex, armPawTex, solarLynxTex } = textures;

  const rigRoot = new PIXI.Container();
  rigRoot.position.set(216, 224);
  rigRoot.scale.set(0.62);

  const torsoGroup = new PIXI.Container();
  const armScrollPivot = new PIXI.Container();
  armScrollPivot.position.set(-54, -76);
  const armScrollSprite = new PIXI.Sprite(armScrollTex);
  armScrollSprite.anchor.set(0.76, 0.8);
  armScrollSprite.scale.set(174 / Math.max(1, armScrollTex.height));
  armScrollPivot.addChild(armScrollSprite);

  const armPawPivot = new PIXI.Container();
  armPawPivot.position.set(56, -74);
  const armPawSprite = new PIXI.Sprite(armPawTex);
  armPawSprite.anchor.set(0.24, 0.8);
  armPawSprite.scale.set(168 / Math.max(1, armPawTex.height));
  armPawPivot.addChild(armPawSprite);

  const torsoSprite = new PIXI.Sprite(torsoTex);
  torsoSprite.anchor.set(0.5, 0.92);
  torsoSprite.scale.set(194 / Math.max(1, torsoTex.height));

  const headGroup = new PIXI.Container();
  headGroup.position.set(0, -152);
  const headSprite = new PIXI.Sprite(headTex);
  headSprite.anchor.set(0.5, 0.65);
  headSprite.scale.set(170 / Math.max(1, headTex.height));
  headGroup.addChild(headSprite);

  const leftPupil = new PIXI.Graphics().circle(0, 0, 3.6).fill({ color: 0x10b981, alpha: 0.72 });
  const rightPupil = new PIXI.Graphics().circle(0, 0, 3.6).fill({ color: 0x10b981, alpha: 0.72 });
  leftPupil.blendMode = "add";
  rightPupil.blendMode = "add";
  leftPupil.position.set(-17, -7);
  rightPupil.position.set(17, -7);

  const leftLid = new PIXI.Graphics().ellipse(0, 0, 12, 9.5).fill(0xc97b18);
  const rightLid = new PIXI.Graphics().ellipse(0, 0, 12, 9.5).fill(0xc97b18);
  leftLid.position.set(-17, -7);
  rightLid.position.set(17, -7);
  leftLid.scale.y = 0;
  rightLid.scale.y = 0;
  headGroup.addChild(leftPupil, rightPupil, leftLid, rightLid);

  torsoGroup.addChild(armScrollPivot, armPawPivot, torsoSprite, headGroup);
  rigRoot.addChild(torsoGroup);

  const solarSprite = new PIXI.Sprite(solarLynxTex);
  solarSprite.anchor.set(0.5, 0.88);
  solarSprite.position.set(0, 10);
  solarSprite.scale.set(296 / Math.max(1, solarLynxTex.height));

  const solarMask = new PIXI.Graphics().rect(-220, 60, 440, 0).fill(0xffffff);
  solarSprite.mask = solarMask;
  rigRoot.addChild(solarMask, solarSprite);

  const specularBar = new PIXI.Graphics().rect(-180, -8, 360, 12).fill({ color: 0xfef08a, alpha: 0.75 });
  specularBar.blendMode = "add";
  specularBar.alpha = 0;
  rigRoot.addChild(specularBar);

  stage.addChild(rigRoot);

  let stateFrameCount = 0;
  let lastRigState: CharacterAnimationState = "CHARACTER_BREATHING";
  let currentGoldMix = 0;

  return {
    update({ dtSec, elapsedSec, isSpinning, isRevealed, won, reducedMotion }) {
      let targetRigState: CharacterAnimationState;
      if (isSpinning) {
        targetRigState = "CHARACTER_GESTURE";
      } else if (isRevealed && won) {
        targetRigState = "CHARACTER_TRANSFORMATION";
      } else if (currentGoldMix > 0.04) {
        targetRigState = "CHARACTER_RETURN";
      } else {
        const cycleSlot = Math.floor(elapsedSec / 3.5) % 4;
        targetRigState = cycleSlot === 1 ? "CHARACTER_BLINK" : cycleSlot === 2 ? "CHARACTER_LOOK" : "CHARACTER_BREATHING";
      }

      if (targetRigState !== lastRigState) {
        lastRigState = targetRigState;
        stateFrameCount = targetRigState === "CHARACTER_TRANSFORMATION" ? 36 : 0;
      } else {
        stateFrameCount += reducedMotion ? 0 : Math.max(1, Math.round(dtSec * 60));
      }

      const pose = evaluateCharacterFrame(targetRigState, reducedMotion ? 110 : stateFrameCount);
      torsoGroup.position.set(0, pose.torsoY);
      torsoGroup.scale.set(pose.torsoScaleX, pose.torsoScaleY);
      headGroup.position.set(pose.headX, -152 + pose.headY);
      headGroup.rotation = pose.headRot;

      const scanX = isSpinning && !reducedMotion ? Math.sin(elapsedSec * 5) * 3.0 : pose.gazeX * 0.35;
      const scanY = isSpinning ? 2.2 : pose.gazeY * 0.35;
      leftPupil.position.set(-17 + scanX, -7 + scanY);
      rightPupil.position.set(17 + scanX, -7 + scanY);
      leftLid.scale.y = pose.eyelidClose;
      rightLid.scale.y = pose.eyelidClose;

      armScrollPivot.rotation = pose.rightArmRot - (isSpinning && !reducedMotion ? Math.sin(elapsedSec * 8) * 0.16 : 0);
      armScrollPivot.position.y = -76 + pose.rightArmY;
      armPawPivot.rotation = pose.leftArmRot + (isSpinning && !reducedMotion ? Math.cos(elapsedSec * 7) * 0.14 : 0);
      armPawPivot.position.y = -74 + pose.leftArmY;

      const targetGold =
        targetRigState === "CHARACTER_TRANSFORMATION"
          ? pose.materialGoldMix
          : targetRigState === "CHARACTER_RETURN"
            ? Math.min(currentGoldMix, pose.materialGoldMix)
            : 0;
      currentGoldMix = targetGold;
      const revealH = currentGoldMix * 310;
      solarMask.clear().rect(-220, 40 - revealH, 440, revealH + 10).fill(0xffffff);
      solarSprite.alpha = currentGoldMix > 0.01 ? 1 : 0;
      torsoGroup.alpha = 1 - Math.max(0, currentGoldMix - 0.5) * 0.9;

      if (pose.specularSweep > 0 && pose.specularSweep < 0.99) {
        specularBar.alpha = Math.sin(pose.specularSweep * Math.PI) * 0.85;
        specularBar.position.y = 40 - revealH;
      } else {
        specularBar.alpha = 0;
      }

      return { rigState: targetRigState, goldReveal: currentGoldMix };
    },
  };
}
