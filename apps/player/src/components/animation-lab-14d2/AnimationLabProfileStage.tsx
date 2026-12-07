"use client";

import { useEffect, useRef } from "react";
import type { Graphics as PixiGraphics } from "pixi.js";
import {
  evaluateCharacterFrame,
  type CharacterAnimationState,
} from "@/lib/animation-lab-14d2/character-rig";
import { evaluateLightingSnapshot, type EnvironmentConfig } from "@/lib/animation-lab-14d2/environment-effects";
import { mountHareTopRig } from "@/components/jade-hare-14d4/hare-rig-stage";
import {
  buildHare343Frame,
  buildHareVolumetricRays,
  drawHareWinningLinesAndContours,
  REEL_ROWS,
  REEL_TOP_Y,
  REEL_W,
  REEL_X,
} from "@/components/jade-hare-14d4/hare-scene-draw";
import {
  getRabbitStateSpec,
  type RabbitAnimationState,
} from "@/lib/jade-hare-14d4/rabbit-rig";
import { HARE_REGULAR_SYMBOLS } from "@/lib/jade-hare-14d4/symbols";
import {
  attachContextLossHandlers,
  createPixiTeardownController,
  hasWebGlRuntimeApi,
  loadLocalPixiTexture,
  resolvePixiRuntimeConfig,
} from "@/lib/renderer/pixi-lifecycle";

export type LabProfileId = "obsidian-bull" | "guardian-lynx" | "jade-hare";

export interface AnimationLabProfileStageProps {
  readonly profile: "guardian-lynx" | "jade-hare";
  readonly hareState: RabbitAnimationState;
  readonly lynxState: CharacterAnimationState;
  readonly frame: number;
  readonly playing: boolean;
  readonly reducedMotion: boolean;
  readonly envConfig: EnvironmentConfig;
  readonly showSymbolMotion: boolean;
  readonly cinematicSeq: boolean;
  readonly onFrameReport: (frame: number) => void;
}

const W = 432;
const H = 768;

export function AnimationLabProfileStage(props: AnimationLabProfileStageProps) {
  const { profile, hareState, lynxState, frame, playing } = props;
  const hostRef = useRef<HTMLDivElement | null>(null);
  const propsRef = useRef(props);
  const frameRef = useRef(frame);
  const lastReportRef = useRef(0);

  useEffect(() => {
    propsRef.current = props;
    if (!playing) frameRef.current = frame;
  }, [props, frame, playing]);

  useEffect(() => {
    frameRef.current = 0;
  }, [profile, hareState, lynxState]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host || !hasWebGlRuntimeApi()) return;

    const teardown = createPixiTeardownController();
    let appInstance: InstanceType<typeof import("pixi.js").Application> | null = null;

    async function mount() {
      let PIXI: typeof import("pixi.js");
      let app: InstanceType<typeof import("pixi.js").Application>;
      try {
        [PIXI] = await Promise.all([import("pixi.js"), import("pixi.js/unsafe-eval")]);
        if (teardown.isDisposed() || !host) return;
        const cfg = resolvePixiRuntimeConfig({ maxFps: 60 });
        app = new PIXI.Application();
        await app.init({
          width: W,
          height: H,
          backgroundColor: profile === "jade-hare" ? 0x0f0c29 : 0x1e080c,
          antialias: cfg.antialias,
          resolution: cfg.resolution,
          autoDensity: true,
          preference: cfg.preference,
          powerPreference: cfg.powerPreference,
          autoStart: false,
        });
        app.ticker.maxFPS = cfg.maxFps;
        const detach = attachContextLossHandlers(app.canvas, () => {});
        if (!teardown.registerApp(app, detach)) return;
        appInstance = app;
      } catch {
        return;
      }

      try {
        app.canvas.setAttribute("data-testid", `anim-lab-canvas-${profile}`);
        app.canvas.style.width = "100%";
        app.canvas.style.height = "100%";
        app.canvas.style.display = "block";
        host.replaceChildren(app.canvas);

        if (profile === "guardian-lynx") {
          const [bgTex, headTex, torsoTex, armSTex, armPTex, solarTex] = await Promise.all([
            loadLocalPixiTexture(PIXI, "/art/guardian-lynx-14d/lynx-temple-backdrop.webp"),
            loadLocalPixiTexture(PIXI, "/art/guardian-lynx-14d/rig/lynx-head.webp"),
            loadLocalPixiTexture(PIXI, "/art/guardian-lynx-14d/rig/lynx-torso.webp"),
            loadLocalPixiTexture(PIXI, "/art/guardian-lynx-14d/rig/lynx-arm-scroll.webp"),
            loadLocalPixiTexture(PIXI, "/art/guardian-lynx-14d/rig/lynx-arm-paw.webp"),
            loadLocalPixiTexture(PIXI, "/art/guardian-lynx-14d/rig/lynx-transformed-solar.webp"),
          ]);
          if (teardown.isDisposed()) return;

          const bg = new PIXI.Sprite(bgTex);
          bg.anchor.set(0.5);
          bg.position.set(W / 2, H / 2);
          bg.scale.set(Math.max(W / bgTex.width, H / bgTex.height));
          app.stage.addChild(bg);

          const rigRoot = new PIXI.Container();
          rigRoot.position.set(216, 480);
          rigRoot.scale.set(1.0);
          const torsoGrp = new PIXI.Container();
          const armL = new PIXI.Sprite(armSTex);
          armL.anchor.set(0.76, 0.8);
          armL.position.set(-54, -76);
          armL.scale.set(174 / Math.max(1, armSTex.height));
          const armR = new PIXI.Sprite(armPTex);
          armR.anchor.set(0.24, 0.8);
          armR.position.set(56, -74);
          armR.scale.set(168 / Math.max(1, armPTex.height));
          const torso = new PIXI.Sprite(torsoTex);
          torso.anchor.set(0.5, 0.92);
          torso.scale.set(194 / Math.max(1, torsoTex.height));
          const headGrp = new PIXI.Container();
          headGrp.position.set(0, -152);
          const head = new PIXI.Sprite(headTex);
          head.anchor.set(0.5, 0.65);
          head.scale.set(170 / Math.max(1, headTex.height));
          const lidL = new PIXI.Graphics().ellipse(-17, -7, 12, 9.5).fill(0xc97b18);
          const lidR = new PIXI.Graphics().ellipse(17, -7, 12, 9.5).fill(0xc97b18);
          lidL.scale.y = 0;
          lidR.scale.y = 0;
          headGrp.addChild(head, lidL, lidR);
          torsoGrp.addChild(armL, armR, torso, headGrp);
          const solar = new PIXI.Sprite(solarTex);
          solar.anchor.set(0.5, 0.88);
          solar.position.set(0, 10);
          solar.scale.set(296 / Math.max(1, solarTex.height));
          const mask = new PIXI.Graphics().rect(-220, 60, 440, 0).fill(0xffffff);
          solar.mask = mask;
          rigRoot.addChild(torsoGrp, mask, solar);
          app.stage.addChild(rigRoot);

          app.ticker.add((ticker) => {
            const p = propsRef.current;
            if (p.playing && !p.reducedMotion) {
              frameRef.current = (frameRef.current + Math.max(1, Math.round((ticker.deltaMS / 1000) * 60))) % 150;
              if (performance.now() - lastReportRef.current > 60) {
                lastReportRef.current = performance.now();
                p.onFrameReport(Math.round(frameRef.current));
              }
            }
            const pose = evaluateCharacterFrame(p.lynxState, frameRef.current);
            torsoGrp.y = pose.torsoY;
            torsoGrp.scale.set(pose.torsoScaleX, pose.torsoScaleY);
            headGrp.position.set(pose.headX, -152 + pose.headY);
            headGrp.rotation = pose.headRot;
            lidL.scale.y = pose.eyelidClose;
            lidR.scale.y = pose.eyelidClose;
            armL.rotation = pose.rightArmRot;
            armR.rotation = pose.leftArmRot;
            const revealH = pose.materialGoldMix * 320;
            mask.clear().rect(-220, 40 - revealH, 440, revealH + 10).fill(0xffffff);
            solar.alpha = pose.materialGoldMix > 0.01 ? 1 : 0;
            torsoGrp.alpha = 1 - Math.max(0, pose.materialGoldMix - 0.5) * 0.9;
          });
          app.ticker.start();
          return;
        }

        // Perfil JADE HARE (14D.4 + 14D.5.1): 12 estados + física de orelhas + mini palco 3-4-3
        const [
          bgTex,
          torsoTex,
          headTex,
          earLTex,
          earRTex,
          armLTex,
          armRTex,
          skateTex,
          goldTex,
          leapTex,
          ...symTexs
        ] = await Promise.all([
          loadLocalPixiTexture(PIXI, "/art/games/jade-hare/backgrounds/hare-neon-pagoda.webp"),
          loadLocalPixiTexture(PIXI, "/art/games/jade-hare/character-rig/hare-torso.webp"),
          loadLocalPixiTexture(PIXI, "/art/games/jade-hare/character-rig/hare-head.webp"),
          loadLocalPixiTexture(PIXI, "/art/games/jade-hare/character-rig/hare-ear-left.webp"),
          loadLocalPixiTexture(PIXI, "/art/games/jade-hare/character-rig/hare-ear-right.webp"),
          loadLocalPixiTexture(PIXI, "/art/games/jade-hare/character-rig/hare-arm-left.webp"),
          loadLocalPixiTexture(PIXI, "/art/games/jade-hare/character-rig/hare-arm-right.webp"),
          loadLocalPixiTexture(PIXI, "/art/games/jade-hare/character-rig/hare-accessory-skate.webp"),
          loadLocalPixiTexture(PIXI, "/art/games/jade-hare/character-poses/hare-celebrate-gold.webp"),
          loadLocalPixiTexture(PIXI, "/art/games/jade-hare/character-poses/hare-foreground-leap.webp"),
          ...HARE_REGULAR_SYMBOLS.slice(0, 6).map((s) => loadLocalPixiTexture(PIXI, s.webpSrc)),
        ]);
        if (teardown.isDisposed()) return;

        const bg = new PIXI.Sprite(bgTex);
        bg.anchor.set(0.5);
        bg.position.set(W / 2, H / 2);
        bg.scale.set(Math.max(W / bgTex.width, H / bgTex.height));
        const lightWash = new PIXI.Graphics().rect(0, 0, W, H).fill({ color: 0xfacc15, alpha: 0.2 });
        lightWash.blendMode = "add";
        const rays = buildHareVolumetricRays(PIXI);
        rays.position.set(216, 150);
        app.stage.addChild(bg, lightWash, rays);

        const topLayer = new PIXI.Container();
        app.stage.addChild(topLayer);

        // Palco reduzido 3-4-3 na metade inferior para provar movimento de símbolos + contorno 14D.5.1
        const stageWrap = new PIXI.Container();
        stageWrap.position.set(22, 62);
        stageWrap.scale.set(0.89);
        const { shimmerMask } = buildHare343Frame(PIXI, stageWrap);
        const labShimmerBar = new PIXI.Graphics().rect(-42, 180, 46, 520).fill({ color: 0xfef9c3, alpha: 0.34 });
        labShimmerBar.blendMode = "add";
        labShimmerBar.rotation = 0.22;
        labShimmerBar.mask = shimmerMask;
        stageWrap.addChild(labShimmerBar);
        const symSprites: InstanceType<typeof PIXI.Sprite>[] = [];
        for (let c = 0; c < 3; c++) {
          for (let r = 0; r < REEL_ROWS[c]!; r++) {
            const sp = new PIXI.Sprite(symTexs[(c * 3 + r) % symTexs.length]!);
            sp.anchor.set(0.5);
            sp.position.set(REEL_X[c]! + REEL_W / 2, REEL_TOP_Y[c]! + r * 104 + 52);
            sp.scale.set(74 / Math.max(1, sp.texture.width));
            stageWrap.addChild(sp);
            symSprites.push(sp);
          }
        }
        const linesGfx = new PIXI.Graphics();
        stageWrap.addChild(linesGfx);
        app.stage.addChild(stageWrap);

        const fgLayer = new PIXI.Container();
        app.stage.addChild(fgLayer);
        const rigHandle = mountHareTopRig(PIXI, topLayer, fgLayer, {
          torsoTex,
          headTex,
          earLeftTex: earLTex,
          earRightTex: earRTex,
          armLeftTex: armLTex,
          armRightTex: armRTex,
          skateTex,
          goldPoseTex: goldTex,
          leapPoseTex: leapTex,
        });

        const particlesLayer = new PIXI.Container();
        const pts: { g: PixiGraphics; x: number; y: number; vy: number }[] = [];
        for (let i = 0; i < 16; i++) {
          const g = new PIXI.Graphics().circle(0, 0, 2).fill(i % 2 === 0 ? 0xfacc15 : 0x34d399);
          g.blendMode = "add";
          const x = 30 + ((i * 53) % (W - 60)), y = 50 + ((i * 73) % (H - 100));
          g.position.set(x, y);
          particlesLayer.addChild(g);
          pts.push({ g, x, y, vy: 22 + (i % 4) * 8 });
        }
        app.stage.addChild(particlesLayer);

        let elapsed = 0;
        app.ticker.add((ticker) => {
          const dtSec = Math.min(0.05, ticker.deltaMS / 1000);
          elapsed += dtSec;
          const p = propsRef.current;
          const spec = getRabbitStateSpec(p.hareState);
          if (p.playing && !p.reducedMotion) {
            const nxt = frameRef.current + Math.max(1, Math.round(dtSec * 60));
            frameRef.current = spec.loop ? nxt % spec.durationFrames : Math.min(spec.durationFrames, nxt);
            if (performance.now() - lastReportRef.current > 60) {
              lastReportRef.current = performance.now();
              p.onFrameReport(Math.round(frameRef.current));
            }
          }
          const cinProg = p.cinematicSeq ? ((elapsed * 0.35) % 1) : null;
          const { pose, cinematic } = rigHandle.update({
            dtSec,
            elapsedSec: elapsed,
            isSpinning: p.showSymbolMotion,
            isRevealed: p.cinematicSeq,
            won: p.cinematicSeq,
            cinematicProgress: cinProg,
            overrideState: p.hareState,
            overrideFrame: frameRef.current,
            reducedMotion: p.reducedMotion,
          });

          const snap = evaluateLightingSnapshot(p.envConfig.lightingMode, pose.goldMix);
          lightWash.alpha = p.cinematicSeq ? 0.26 : snap.gradientAlpha * 0.65;
          rays.visible = p.envConfig.volumetricLight || p.cinematicSeq;
          rays.alpha = 0.22 + snap.gradientAlpha * 0.85;
          rays.rotation += p.reducedMotion ? 0 : dtSec * 0.4;
          particlesLayer.visible = p.envConfig.particles || p.cinematicSeq;
          for (const pt of pts) {
            if (!p.reducedMotion) {
              pt.y -= pt.vy * dtSec;
              if (pt.y < 20) pt.y = H - 40;
              pt.g.position.set(pt.x + Math.sin(elapsed * 2 + pt.x) * 6, pt.y);
            }
          }
          if (p.showSymbolMotion && !p.reducedMotion) {
            symSprites.forEach((sp, i) => {
              sp.scale.y = (74 / Math.max(1, sp.texture.height)) * (1 + 0.08 * Math.sin(elapsed * 9 + i));
            });
          }
          drawHareWinningLinesAndContours(
            linesGfx,
            p.cinematicSeq ? [1, 4] : [],
            new Set(["0:1", "1:1", "2:1"]),
            p.cinematicSeq ? cinematic.symbolContourAlpha : pose.goldMix * 0.7,
            p.reducedMotion ? 0 : Math.sin(elapsed * 6),
          );
        });
        app.ticker.start();
      } catch {
        // Fallback gracioso
      }
    }

    void mount();
    return () => {
      appInstance?.ticker.stop();
      appInstance = null;
      teardown.dispose();
    };
  }, [profile]);

  return <div ref={hostRef} className="h-full w-full" />;
}
