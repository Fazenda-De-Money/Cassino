import type { Container as PixiContainer, Sprite as PixiSprite, Texture as PixiTexture } from "pixi.js";
import {
  evaluateLynxRigV2,
  type LynxExpressionId,
  type LynxPoseId,
  type LynxScenePhase,
} from "@/lib/guardian-lynx-14d/scene-controller";

export interface LynxRigV2Textures {
  readonly torsoTex: PixiTexture;
  readonly headTex: PixiTexture;
  readonly armLTex: PixiTexture;
  readonly armRTex: PixiTexture;
  readonly capeTex: PixiTexture;
  readonly goldOverlayTex: PixiTexture;
  readonly expressions: Record<LynxExpressionId, PixiTexture>;
  readonly poses: Record<"crossed_arms" | "raised_arms" | "golden_pose", PixiTexture>;
}

export interface LynxTopRigHandle {
  update: (params: {
    elapsedSec: number;
    pose: LynxPoseId;
    expression: LynxExpressionId;
    goldenActive: boolean;
    phase: LynxScenePhase;
    phaseProgress: number;
    isSpinning: boolean;
    isRevealed: boolean;
    won: boolean;
    reducedMotion: boolean;
  }) => { goldMix: number; fullPoseWeight: number };
}

export function mountLynxTopRig(
  PIXI: typeof import("pixi.js"),
  stage: PixiContainer,
  textures: LynxRigV2Textures,
): LynxTopRigHandle {
  const rigRoot = new PIXI.Container();
  rigRoot.position.set(216, 232);

  // Capa traseira com MeshPlane deformável para movimento secundário suave (cape_01..04)
  const capeMesh = new PIXI.MeshPlane({ texture: textures.capeTex, verticesX: 6, verticesY: 8 });
  const capeScale = 175 / Math.max(1, textures.capeTex.height);
  capeMesh.scale.set(capeScale);
  capeMesh.position.set(-(textures.capeTex.width * capeScale) / 2, -162);
  const capeBuf = capeMesh.geometry.getBuffer("aPosition");
  const capeBase = new Float32Array(capeBuf.data);

  const pelvisGroup = new PIXI.Container();
  const spineGroup = new PIXI.Container();

  const armLPivot = new PIXI.Container();
  armLPivot.position.set(-48, -120);
  const armLSprite = new PIXI.Sprite(textures.armLTex);
  armLSprite.anchor.set(0.5, 0.12);
  armLSprite.scale.set(108 / Math.max(1, textures.armLTex.height));
  armLPivot.addChild(armLSprite);

  const armRPivot = new PIXI.Container();
  armRPivot.position.set(48, -120);
  const armRSprite = new PIXI.Sprite(textures.armRTex);
  armRSprite.anchor.set(0.5, 0.12);
  const armRScale = 108 / Math.max(1, textures.armRTex.height);
  armRSprite.scale.set(-armRScale, armRScale);
  armRPivot.addChild(armRSprite);

  const torsoSprite = new PIXI.Sprite(textures.torsoTex);
  torsoSprite.anchor.set(0.5, 0.96);
  torsoSprite.scale.set(138 / Math.max(1, textures.torsoTex.height));

  const neckGroup = new PIXI.Container();
  neckGroup.position.set(0, -132);
  const headGroup = new PIXI.Container();

  const headSprite = new PIXI.Sprite(textures.headTex);
  headSprite.anchor.set(0.5, 0.85);
  headSprite.scale.set(82 / Math.max(1, textures.headTex.height));
  headGroup.addChild(headSprite);

  const expressionSprites = {} as Record<LynxExpressionId, PixiSprite>;
  (Object.keys(textures.expressions) as LynxExpressionId[]).forEach((expId) => {
    const tex = textures.expressions[expId];
    const sp = new PIXI.Sprite(tex);
    sp.anchor.set(0.5, 0.84);
    sp.scale.set(96 / Math.max(1, tex.height));
    sp.alpha = expId === "neutral" ? 1 : 0;
    headGroup.addChild(sp);
    expressionSprites[expId] = sp;
  });

  neckGroup.addChild(headGroup);
  spineGroup.addChild(armLPivot, armRPivot, torsoSprite, neckGroup);
  pelvisGroup.addChild(capeMesh, spineGroup);
  rigRoot.addChild(pelvisGroup);

  // Camada de poses teatrais inteiras (braços cruzados, braços erguidos, pose dourada preservando manchas)
  const fullPoseSprites = {
    crossed_arms: new PIXI.Sprite(textures.poses.crossed_arms),
    raised_arms: new PIXI.Sprite(textures.poses.raised_arms),
    golden_pose: new PIXI.Sprite(textures.poses.golden_pose),
  };
  for (const sp of Object.values(fullPoseSprites)) {
    sp.anchor.set(0.5, 0.56);
    sp.scale.set(356 / Math.max(1, sp.texture.height));
    sp.position.set(0, -68);
    sp.alpha = 0;
    rigRoot.addChild(sp);
  }

  // Sobreposição dourada por camada (transformação dourada mantendo textura do pelo/armadura)
  const goldOverlay = new PIXI.Sprite(textures.goldOverlayTex);
  goldOverlay.anchor.set(0.5, 0.92);
  goldOverlay.scale.set(220 / Math.max(1, textures.goldOverlayTex.height));
  goldOverlay.position.set(0, 8);
  goldOverlay.alpha = 0;
  rigRoot.addChild(goldOverlay);

  const specularSweepBar = new PIXI.Graphics()
    .rect(-110, -6, 220, 10)
    .fill({ color: 0xfef08a, alpha: 0.55 });
  specularSweepBar.blendMode = "add";
  specularSweepBar.alpha = 0;
  rigRoot.addChild(specularSweepBar);

  stage.addChild(rigRoot);

  return {
    update(params) {
      const f = evaluateLynxRigV2(params);

      pelvisGroup.position.set(f.pelvisX, f.pelvisY);
      spineGroup.rotation = f.spineRot;
      spineGroup.scale.set(1, f.spineScaleY);
      neckGroup.rotation = f.neckRot;
      headGroup.position.set(f.headX, f.headY);
      headGroup.rotation = f.headRot;

      armLPivot.rotation = f.armLRot;
      armLPivot.position.y = -120 + f.armLY;
      armRPivot.rotation = f.armRRot;
      armRPivot.position.y = -120 + f.armRY;

      // Crossfade suave entre base articulada e expressão ativa
      const showExpressionPortrait = params.expression !== "neutral" || f.fullPoseWeight < 0.5;
      headSprite.alpha = showExpressionPortrait ? 0 : 1;
      for (const expId of Object.keys(expressionSprites) as LynxExpressionId[]) {
        expressionSprites[expId]!.alpha = expId === params.expression && showExpressionPortrait ? 1 : 0;
      }

      // Ondulação secundária da capa via MeshPlane
      if (f.capeWaveAmp > 0) {
        const data = capeBuf.data as Float32Array;
        const hPx = Math.max(1, textures.capeTex.height);
        for (let i = 0; i < data.length; i += 2) {
          const bx = capeBase[i]!;
          const by = capeBase[i + 1]!;
          const ratio = Math.max(0, by / hPx);
          data[i] = bx + Math.sin(params.elapsedSec * f.capeWaveFreq + ratio * 3.8) * f.capeWaveAmp * ratio;
          data[i + 1] = by;
        }
        capeBuf.update();
      }

      // Controle limpo entre rig modular e poses teatrais completas (sem escalar o corpo inteiro!)
      const activeFullPose =
        params.pose === "crossed_arms" || params.pose === "raised_arms" || params.pose === "golden_pose"
          ? params.pose
          : null;
      const modularAlpha = activeFullPose ? Math.max(0, 1 - f.fullPoseWeight) : 1;
      pelvisGroup.alpha = modularAlpha;
      fullPoseSprites.crossed_arms.alpha = activeFullPose === "crossed_arms" ? f.fullPoseWeight : 0;
      fullPoseSprites.raised_arms.alpha = activeFullPose === "raised_arms" ? f.fullPoseWeight : 0;
      fullPoseSprites.golden_pose.alpha =
        activeFullPose === "golden_pose" ? Math.max(f.fullPoseWeight, f.goldMix) : 0;

      goldOverlay.alpha = activeFullPose === "golden_pose" ? 0 : f.goldMix * 0.72 * modularAlpha;
      if (f.goldMix > 0.1 && !params.reducedMotion) {
        specularSweepBar.alpha = Math.sin(f.specularSweep * Math.PI) * 0.45 * f.goldMix;
        specularSweepBar.position.y = -210 + f.specularSweep * 210;
      } else {
        specularSweepBar.alpha = 0;
      }

      return { goldMix: f.goldMix, fullPoseWeight: f.fullPoseWeight };
    },
  };
}
