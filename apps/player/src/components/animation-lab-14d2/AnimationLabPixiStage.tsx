"use client";

import { useEffect, useRef } from "react";
import type {
  Graphics as PixiGraphics,
  MeshPlane as PixiMeshPlane,
  Sprite as PixiSprite,
} from "pixi.js";
import {
  evaluateCharacterFrame,
  getCharacterStateSpec,
  type CharacterAnimationState,
  type RigBonePose,
} from "@/lib/animation-lab-14d2/character-rig";
import {
  evaluateLightingSnapshot,
  type EnvironmentConfig,
} from "@/lib/animation-lab-14d2/environment-effects";
import {
  attachContextLossHandlers,
  createPixiTeardownController,
  hasWebGlRuntimeApi,
  loadLocalPixiTexture,
  resolvePixiRuntimeConfig,
} from "@/lib/renderer/pixi-lifecycle";

export const LAB_SCENE_W = 432;
export const LAB_SCENE_H = 768;

export interface AnimationLabMetrics {
  readonly webglActive: boolean;
  readonly drawFrames: number;
  readonly fpsAvg: number;
  readonly state: CharacterAnimationState;
  readonly currentFrame: number;
  readonly rigPose: RigBonePose;
}

declare global {
  interface Window {
    __animationLabMetrics?: AnimationLabMetrics;
  }
}

export interface AnimationLabPixiStageProps {
  readonly animState: CharacterAnimationState;
  readonly frame: number;
  readonly playing: boolean;
  readonly playbackRate: number;
  readonly reducedMotion: boolean;
  readonly envConfig: EnvironmentConfig;
  readonly onFrameReport: (frame: number, stoppedAtEnd?: boolean) => void;
  readonly onFallbackToggle?: () => void;
}

interface FloatingParticle {
  gfx: PixiGraphics;
  x: number;
  y: number;
  vy: number;
  phase: number;
}

export function AnimationLabPixiStage(props: AnimationLabPixiStageProps) {
  const { animState, frame, playing, playbackRate, reducedMotion, envConfig } = props;
  const hostRef = useRef<HTMLDivElement | null>(null);
  const propsRef = useRef(props);
  const internalFrameRef = useRef(frame);
  const lastReportTsRef = useRef(0);

  useEffect(() => {
    propsRef.current = props;
    if (!playing) {
      internalFrameRef.current = frame;
    }
  }, [props, frame, playing]);

  useEffect(() => {
    internalFrameRef.current = 0;
  }, [animState]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    if (!hasWebGlRuntimeApi()) {
      propsRef.current.onFallbackToggle?.();
      return;
    }

    const teardown = createPixiTeardownController();
    let appInstance: InstanceType<typeof import("pixi.js").Application> | null = null;

    const onVisibility = () => {
      if (!appInstance) return;
      if (document.hidden) appInstance.ticker.stop();
      else appInstance.ticker.start();
    };

    async function mount() {
      let PIXI: typeof import("pixi.js");
      let app: InstanceType<typeof import("pixi.js").Application>;
      try {
        [PIXI] = await Promise.all([import("pixi.js"), import("pixi.js/unsafe-eval")]);
        if (teardown.isDisposed() || !host) return;

        const cfg = resolvePixiRuntimeConfig({ maxFps: 60 });
        app = new PIXI.Application();
        await app.init({
          width: LAB_SCENE_W,
          height: LAB_SCENE_H,
          backgroundColor: 0x080e0b,
          antialias: cfg.antialias,
          resolution: cfg.resolution,
          autoDensity: true,
          preference: cfg.preference,
          powerPreference: cfg.powerPreference,
          autoStart: false,
        });
        app.ticker.maxFPS = cfg.maxFps;
        const detach = attachContextLossHandlers(app.canvas, () => {
          propsRef.current.onFallbackToggle?.();
        });
        if (!teardown.registerApp(app, detach)) return;
        appInstance = app;
      } catch {
        if (!teardown.isDisposed()) propsRef.current.onFallbackToggle?.();
        return;
      }

      try {
        const [
          bgEmeraldTex,
          bgGoldTex,
          cloudsTex,
          bannerTex,
          torsoTex,
          headTex,
          armLTex,
          armRTex,
          crystalTex,
          goldBullTex,
        ] = await Promise.all([
          loadLocalPixiTexture(PIXI, "/art/obsidian-bull-13d3/sanctuary-backdrop.webp"),
          loadLocalPixiTexture(PIXI, "/art/animation-lab-14d2/env-sanctuary-gold.webp"),
          loadLocalPixiTexture(PIXI, "/art/animation-lab-14d2/env-sky-clouds.webp"),
          loadLocalPixiTexture(PIXI, "/art/animation-lab-14d2/env-banner-jade.webp"),
          loadLocalPixiTexture(PIXI, "/art/animation-lab-14d2/bull-torso-obsidian.webp"),
          loadLocalPixiTexture(PIXI, "/art/animation-lab-14d2/bull-head-obsidian.webp"),
          loadLocalPixiTexture(PIXI, "/art/animation-lab-14d2/bull-arm-left.webp"),
          loadLocalPixiTexture(PIXI, "/art/animation-lab-14d2/bull-arm-right.webp"),
          loadLocalPixiTexture(PIXI, "/art/animation-lab-14d2/bull-crystal-relic.webp"),
          loadLocalPixiTexture(PIXI, "/art/animation-lab-14d2/bull-transformed-gold.webp"),
        ]);
        if (teardown.isDisposed() || !host) return;

        app.canvas.setAttribute("data-testid", "animation-lab-pixi-canvas");
        app.canvas.dataset.webglActive = "true";
        app.canvas.style.width = "100%";
        app.canvas.style.height = "100%";
        app.canvas.style.display = "block";
        host.replaceChildren(app.canvas);

        // 1. Cenários base (Esmeralda + Forja Dourada) & Parallax Nuvens
        const bgLayer = new PIXI.Container();
        const coverScale = Math.max(LAB_SCENE_W / bgEmeraldTex.width, LAB_SCENE_H / bgEmeraldTex.height);
        const bgEmerald = new PIXI.Sprite(bgEmeraldTex);
        bgEmerald.anchor.set(0.5);
        bgEmerald.position.set(LAB_SCENE_W / 2, LAB_SCENE_H / 2);
        bgEmerald.scale.set(coverScale * 1.04);

        const bgGold = new PIXI.Sprite(bgGoldTex);
        bgGold.anchor.set(0.5);
        bgGold.position.set(LAB_SCENE_W / 2, LAB_SCENE_H / 2);
        bgGold.scale.set(Math.max(LAB_SCENE_W / bgGoldTex.width, LAB_SCENE_H / bgGoldTex.height) * 1.04);
        bgGold.alpha = 0;
        bgLayer.addChild(bgEmerald, bgGold);

        const cloudA = new PIXI.Sprite(cloudsTex);
        const cloudB = new PIXI.Sprite(cloudsTex);
        const cloudScale = LAB_SCENE_W / cloudsTex.width;
        for (const cl of [cloudA, cloudB]) {
          cl.scale.set(cloudScale * 1.15);
          cl.y = 0;
          cl.alpha = 0.42;
        }
        bgLayer.addChild(cloudA, cloudB);

        const gradientOverlay = new PIXI.Graphics();
        gradientOverlay.rect(0, 0, LAB_SCENE_W, LAB_SCENE_H).fill({ color: 0x10b981, alpha: 0.16 });
        gradientOverlay.blendMode = "add";
        bgLayer.addChild(gradientOverlay);
        app.stage.addChild(bgLayer);

        // 2. Luz Volumétrica & Estandartes MeshPlane
        const raysGfx = new PIXI.Graphics();
        for (let i = 0; i < 12; i++) {
          const a0 = (i * Math.PI * 2) / 12;
          const a1 = a0 + 0.16;
          raysGfx.moveTo(0, 0).lineTo(Math.cos(a0) * 290, Math.sin(a0) * 290).lineTo(Math.cos(a1) * 290, Math.sin(a1) * 290).closePath().fill({ color: 0x34d399, alpha: 0.25 });
        }
        raysGfx.blendMode = "add";
        raysGfx.position.set(216, 410);
        app.stage.addChild(raysGfx);

        const makeClothBanner = (bx: number) => {
          const mesh = new PIXI.MeshPlane({ texture: bannerTex, verticesX: 6, verticesY: 12 });
          const sc = 96 / bannerTex.width;
          mesh.scale.set(sc);
          mesh.position.set(bx, 184);
          const buf = mesh.geometry.getBuffer("aPosition");
          const base = new Float32Array(buf.data);
          return { mesh, buf, base, heightPx: bannerTex.height };
        };
        const bannerLeft = makeClothBanner(16);
        const bannerRight = makeClothBanner(LAB_SCENE_W - 112);
        app.stage.addChild(bannerLeft.mesh, bannerRight.mesh);

        // 3. Partículas & Sombra Dinâmica
        const particlesLayer = new PIXI.Container();
        const particles: FloatingParticle[] = [];
        for (let i = 0; i < 24; i++) {
          const gfx = new PIXI.Graphics().circle(0, 0, 1.8 + (i % 3) * 0.9).fill(i % 2 === 0 ? 0xfacc15 : 0x34d399);
          gfx.blendMode = "add";
          const x = 28 + ((i * 61) % (LAB_SCENE_W - 56));
          const y = 70 + ((i * 89) % (LAB_SCENE_H - 130));
          gfx.position.set(x, y);
          particlesLayer.addChild(gfx);
          particles.push({ gfx, x, y, vy: 18 + (i % 4) * 8, phase: i * 0.65 });
        }
        app.stage.addChild(particlesLayer);

        const floorShadow = new PIXI.Graphics().ellipse(216, 650, 128, 20).fill({ color: 0x040705, alpha: 0.72 });
        app.stage.addChild(floorShadow);

        // 4. Hierarquia Skeletal 2D do Touro Obsidiana
        const rigRoot = new PIXI.Container();
        rigRoot.position.set(216, 488);
        rigRoot.scale.set(0.66);

        const torsoGroup = new PIXI.Container();
        const leftArm = new PIXI.Sprite(armLTex);
        leftArm.anchor.set(0.5, 0.14);
        leftArm.position.set(-148, -110);
        leftArm.scale.set(0.76);

        const rightArmGroup = new PIXI.Container();
        rightArmGroup.position.set(140, -108);
        const rightArm = new PIXI.Sprite(armRTex);
        rightArm.anchor.set(0.26, 0.14);
        rightArm.scale.set(0.76);
        const crystalSprite = new PIXI.Sprite(crystalTex);
        crystalSprite.anchor.set(0.5);
        crystalSprite.position.set(108, 66);
        crystalSprite.scale.set(0.64);
        const crystalGlow = new PIXI.Graphics().circle(108, 66, 32).fill({ color: 0x22c55e, alpha: 0.32 });
        crystalGlow.blendMode = "add";
        rightArmGroup.addChild(rightArm, crystalGlow, crystalSprite);

        const torsoSprite = new PIXI.Sprite(torsoTex);
        torsoSprite.anchor.set(0.5);
        const chestGlow = new PIXI.Graphics().circle(0, -32, 34).fill({ color: 0x22c55e, alpha: 0.28 });
        chestGlow.blendMode = "add";

        const headGroup = new PIXI.Container();
        headGroup.position.set(0, -158);
        const headSprite = new PIXI.Sprite(headTex);
        headSprite.anchor.set(0.5, 0.76);
        headSprite.scale.set(0.92);

        const eyeOverlay = new PIXI.Container();
        const pupilL = new PIXI.Graphics().circle(-35, -92, 6.5).fill({ color: 0x86efac, alpha: 0.9 });
        const pupilR = new PIXI.Graphics().circle(35, -92, 6.5).fill({ color: 0x86efac, alpha: 0.9 });
        pupilL.blendMode = "add";
        pupilR.blendMode = "add";
        const eyelidL = new PIXI.Graphics().ellipse(0, 0, 14, 9).fill(0x14171c).stroke({ width: 1.2, color: 0x8a652c });
        eyelidL.position.set(-35, -93);
        eyelidL.scale.y = 0;
        const eyelidR = new PIXI.Graphics().ellipse(0, 0, 14, 9).fill(0x14171c).stroke({ width: 1.2, color: 0x8a652c });
        eyelidR.position.set(35, -93);
        eyelidR.scale.y = 0;
        eyeOverlay.addChild(pupilL, pupilR, eyelidL, eyelidR);
        headGroup.addChild(headSprite, eyeOverlay);

        torsoGroup.addChild(leftArm, rightArmGroup, torsoSprite, chestGlow, headGroup);
        rigRoot.addChild(torsoGroup);
        app.stage.addChild(rigRoot);

        // 5. Material Ouro Forjado + Máscara de Revelação Progressiva + Reflexo Especular
        const goldContainer = new PIXI.Container();
        const goldSprite = new PIXI.Sprite(goldBullTex);
        goldSprite.anchor.set(0.5, 0.86);
        goldSprite.position.set(216, 662);
        goldSprite.scale.set(390 / goldBullTex.height);
        const goldMask = new PIXI.Graphics().rect(0, 0, LAB_SCENE_W, LAB_SCENE_H).fill(0xffffff);
        goldContainer.mask = goldMask;
        goldContainer.addChild(goldSprite);
        app.stage.addChild(goldMask, goldContainer);

        const morphBeam = new PIXI.Graphics().rect(36, -3, LAB_SCENE_W - 72, 6).fill({ color: 0xfef08a, alpha: 0.9 });
        morphBeam.blendMode = "add";
        morphBeam.visible = false;
        app.stage.addChild(morphBeam);

        const specularRibbon = new PIXI.Graphics();
        specularRibbon.poly([-30, 0, 26, 0, -110, 420, -166, 420]).fill({ color: 0xfef9c3, alpha: 0.35 });
        specularRibbon.blendMode = "add";
        specularRibbon.visible = false;
        app.stage.addChild(specularRibbon);

        let totalTickCount = 0;
        const dtWindow: number[] = [];

        const applyClothWave = (b: typeof bannerLeft, phaseSec: number, active: boolean) => {
          const data = b.buf.data;
          for (let i = 0; i < data.length; i += 2) {
            const bx = b.base[i]!;
            const by = b.base[i + 1]!;
            const ratio = Math.max(0, Math.min(1, by / b.heightPx));
            const amp = active ? Math.pow(ratio, 1.35) * 16 : 0;
            data[i] = bx + Math.sin(phaseSec * 2.5 + ratio * 4.5 + bx * 0.015) * amp;
            data[i + 1] = by + (active ? Math.cos(phaseSec * 2.0 + ratio * 3) * ratio * 3 : 0);
          }
          b.buf.update();
        };

        app.ticker.add((ticker) => {
          const cur = propsRef.current;
          const spec = getCharacterStateSpec(cur.animState);
          totalTickCount += 1;
          dtWindow.push(ticker.deltaMS);
          if (dtWindow.length > 45) dtWindow.shift();

          if (cur.playing && !cur.reducedMotion) {
            const step = (ticker.deltaMS / 16.667) * cur.playbackRate;
            const rawNext = internalFrameRef.current + step;
            if (spec.loop) {
              internalFrameRef.current = rawNext % spec.durationFrames;
            } else if (rawNext >= spec.durationFrames) {
              internalFrameRef.current = spec.durationFrames;
              cur.onFrameReport(spec.durationFrames, true);
            } else {
              internalFrameRef.current = rawNext;
            }
            const now = performance.now();
            if (now - lastReportTsRef.current > 70) {
              lastReportTsRef.current = now;
              cur.onFrameReport(Math.floor(internalFrameRef.current), false);
            }
          } else {
            internalFrameRef.current = cur.frame;
          }

          const activeFrame = cur.reducedMotion ? 0 : Math.floor(internalFrameRef.current);
          const pose = evaluateCharacterFrame(cur.animState, activeFrame);
          const phaseSec = activeFrame / 60 + totalTickCount * (cur.playing && !cur.reducedMotion ? 0 : 0.008);
          const env = cur.envConfig;
          const lighting = evaluateLightingSnapshot(env.lightingMode, pose.materialGoldMix);

          // Fundo, Parallax & Nuvens
          bgGold.alpha = lighting.goldBackdropAlpha;
          const pxOffset = env.parallax ? pose.gazeX * 0.8 + Math.sin(phaseSec * 0.7) * 4 : 0;
          bgEmerald.x = LAB_SCENE_W / 2 - pxOffset * 0.35;
          bgGold.x = LAB_SCENE_W / 2 - pxOffset * 0.35;

          const cloudShow = env.clouds;
          cloudA.visible = cloudShow;
          cloudB.visible = cloudShow;
          if (cloudShow) {
            const cw = cloudA.width;
            const shift = ((phaseSec * 16) % cw);
            cloudA.x = -shift - pxOffset * 0.5;
            cloudB.x = cloudA.x + cw - 2;
            cloudA.tint = lighting.skyTintHex;
            cloudB.tint = lighting.skyTintHex;
          }

          gradientOverlay.visible = env.animatedGradients;
          gradientOverlay.alpha = lighting.gradientAlpha * (0.75 + 0.25 * Math.sin(phaseSec * 2));
          gradientOverlay.tint = lighting.rayColorHex;

          // Luz volumétrica, tecidos MeshPlane e sombra
          raysGfx.visible = env.volumetricLight;
          raysGfx.rotation = phaseSec * (0.25 + pose.auraIntensity * 0.65);
          raysGfx.alpha = 0.28 + pose.auraIntensity * 0.62;
          raysGfx.tint = lighting.rayColorHex;

          applyClothWave(bannerLeft, phaseSec, env.fabricMotion && !cur.reducedMotion);
          applyClothWave(bannerRight, phaseSec + 0.9, env.fabricMotion && !cur.reducedMotion);
          bannerLeft.mesh.x = 16 + pxOffset * 0.45;
          bannerRight.mesh.x = LAB_SCENE_W - 112 + pxOffset * 0.45;

          floorShadow.visible = env.shadows;
          floorShadow.scale.set(1 - Math.abs(pose.torsoY) * 0.012);

          // Partículas
          particlesLayer.visible = env.particles;
          if (env.particles) {
            for (const pt of particles) {
              const offsetY = cur.reducedMotion ? 0 : (phaseSec * pt.vy * (1 + pose.auraIntensity)) % (LAB_SCENE_H - 120);
              const ny = ((pt.y - offsetY - 60 + (LAB_SCENE_H - 120)) % (LAB_SCENE_H - 120)) + 60;
              pt.gfx.x = pt.x + Math.sin(phaseSec * 1.4 + pt.phase) * 9 + pxOffset * 0.3;
              pt.gfx.y = ny;
              pt.gfx.alpha = 0.3 + pose.auraIntensity * 0.5;
            }
          }

          // Aplicar rig articulado ao personagem Obsidiana
          rigRoot.x = 216 + pxOffset * 0.15;
          torsoGroup.y = pose.torsoY;
          torsoGroup.scale.set(pose.torsoScaleX, pose.torsoScaleY);
          headGroup.rotation = pose.headRot;
          headGroup.position.set(pose.headX, -158 + pose.headY);
          leftArm.rotation = pose.leftArmRot;
          leftArm.y = -110 + pose.leftArmY;
          rightArmGroup.rotation = pose.rightArmRot;
          rightArmGroup.y = -108 + pose.rightArmY;
          crystalSprite.y = 66 + pose.crystalFloatY;
          crystalSprite.scale.set(0.64 * pose.crystalScale);
          crystalGlow.y = pose.crystalFloatY;
          chestGlow.alpha = 0.2 + pose.auraIntensity * 0.55;

          pupilL.position.set(pose.gazeX * 0.65, pose.gazeY * 0.45);
          pupilR.position.set(pose.gazeX * 0.65, pose.gazeY * 0.45);
          eyelidL.scale.y = pose.eyelidClose;
          eyelidR.scale.y = pose.eyelidClose;

          // Transição real de material Ouro Forjado + barra energética + reflexos especulares
          const mix = pose.materialGoldMix;
          goldContainer.visible = mix > 0.01;
          rigRoot.alpha = 1 - Math.max(0, (mix - 0.68) / 0.32);
          if (mix > 0.01) {
            const revealTopY = 672 - mix * 468;
            goldMask.clear().rect(0, revealTopY, LAB_SCENE_W, LAB_SCENE_H - revealTopY).fill(0xffffff);
            goldSprite.scale.set((390 / goldBullTex.height) * (0.96 + pose.poseTransformMix * 0.06));
            goldSprite.y = 662 + pose.torsoY * 0.6;
            morphBeam.visible = mix > 0.02 && mix < 0.98;
            morphBeam.y = revealTopY;
          } else {
            morphBeam.visible = false;
          }

          const showSpec = env.metallicReflections && (pose.specularSweep > 0.02 || mix > 0.35);
          specularRibbon.visible = showSpec;
          if (showSpec) {
            const sweepU = pose.specularSweep > 0.02 ? pose.specularSweep : (phaseSec * 0.35) % 1;
            specularRibbon.x = 40 + sweepU * 420;
            specularRibbon.y = 220;
          }

          const avgMs = dtWindow.reduce((a, b) => a + b, 0) / Math.max(1, dtWindow.length);
          window.__animationLabMetrics = {
            webglActive: true,
            drawFrames: totalTickCount,
            fpsAvg: Number((1000 / Math.max(1, avgMs)).toFixed(1)),
            state: cur.animState,
            currentFrame: activeFrame,
            rigPose: pose,
          };
        });

        document.addEventListener("visibilitychange", onVisibility);
        if (!document.hidden) app.ticker.start();
      } catch {
        if (!teardown.isDisposed()) propsRef.current.onFallbackToggle?.();
      }
    }

    void mount();
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      appInstance = null;
      teardown.dispose();
    };
  }, []);

  return <div ref={hostRef} data-testid="animation-lab-pixi-stage" className="h-full w-full" />;
}
