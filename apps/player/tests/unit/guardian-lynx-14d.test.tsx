// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { GuardianLynxExperience } from "@/components/guardian-lynx-14d/GuardianLynxExperience";
import { ORIGINAL_FORTUNE_DEMOS } from "@/lib/game-lab-13d2/fixture-provider";
import {
  evaluateLynxRigV2,
  LYNX_EXPRESSIONS,
  LYNX_POSES,
  stepScenePhase,
} from "@/lib/guardian-lynx-14d/scene-controller";
import {
  buildDeterministicReelStrip,
  LYNX_SYMBOLS,
  mapEventBookTo3x3Grid,
  PAYLINES_3X3,
} from "@/lib/guardian-lynx-14d/symbols";

afterEach(() => {
  cleanup();
});

const FORBIDDEN_DASHBOARD_STRINGS = [
  "DOUBLE_CHERRY",
  "CHERRY | LEMON | CHERRY",
  "Condição atendida",
  "Combinação confirmada",
  "Cenário 1/2",
  "Três rolos WebGL prontos",
];

describe("Mission 14D.LYNX V2 — Guardião Lynx Templo de Jade 3x3", () => {
  it("mapeia EventBookV1 para 7 simbolos V2, 5 linhas e tira deterministica sem teleporte", () => {
    expect(LYNX_SYMBOLS).toHaveLength(7);
    expect(LYNX_SYMBOLS.map((s) => s.id)).toEqual([
      "jade_gem",
      "paw_medallion",
      "guardian_shield",
      "amber_lantern",
      "emerald_scroll",
      "jade_flower",
      "jade_leaf",
    ]);
    expect(PAYLINES_3X3).toHaveLength(5);

    const idle = mapEventBookTo3x3Grid(["CHERRY", "LEMON", "CHERRY"], true, 0);
    expect(idle.winningLines).toHaveLength(0);
    expect(idle.fullGridSurge).toBe(false);

    const surgeWin = mapEventBookTo3x3Grid(["CHERRY", "LEMON", "CHERRY"], true, 1);
    expect(surgeWin.winningLines).toHaveLength(5);
    expect(surgeWin.fullGridSurge).toBe(true);
    expect(surgeWin.highlightedKeys.size).toBe(9);

    const targetCol: readonly ["jade_gem", "amber_lantern", "jade_flower"] = [
      "jade_gem",
      "amber_lantern",
      "jade_flower",
    ];
    const strip = buildDeterministicReelStrip(targetCol, 7, 0);
    expect(strip[2]).toBe(targetCol[0]);
    expect(strip[3]).toBe(targetCol[1]);
    expect(strip[4]).toBe(targetCol[2]);
  });

  it("implementa SceneController IDLE->PREPARE->PLAY->HOLD->EXIT->IDLE e cinematica articulada", () => {
    expect(stepScenePhase("IDLE")).toBe("PREPARE");
    expect(stepScenePhase("PREPARE")).toBe("PLAY");
    expect(stepScenePhase("PLAY")).toBe("HOLD");
    expect(stepScenePhase("HOLD")).toBe("EXIT");
    expect(stepScenePhase("EXIT")).toBe("IDLE");

    const fOpen = evaluateLynxRigV2({
      elapsedSec: 1.2,
      pose: "open_hand",
      goldenActive: false,
      phase: "PLAY",
      phaseProgress: 1,
      isSpinning: false,
      isRevealed: false,
      won: false,
      reducedMotion: false,
    });
    expect(fOpen.armLRot).toBeLessThan(0);
    expect(fOpen.goldMix).toBe(0);

    const fGold = evaluateLynxRigV2({
      elapsedSec: 1.2,
      pose: "golden_pose",
      goldenActive: true,
      phase: "HOLD",
      phaseProgress: 0.5,
      isSpinning: false,
      isRevealed: false,
      won: false,
      reducedMotion: true,
    });
    expect(fGold.goldMix).toBe(1);
    expect(fGold.capeWaveAmp).toBe(0);
  });

  it("valida integridade do asset-manifest.json e hashes SHA-256 em disco", () => {
    const publicDir = resolve(__dirname, "../../public");
    const manifestPath = resolve(publicDir, "art/games/guardian-lynx/asset-manifest.json");
    expect(existsSync(manifestPath)).toBe(true);

    const manifest = JSON.parse(readFileSync(manifestPath, "utf-8")) as {
      version: string;
      files: { path: string; sha256: string }[];
    };
    expect(manifest.version).toBe("2.0.0");
    expect(manifest.files.length).toBeGreaterThanOrEqual(60);

    for (const entry of manifest.files) {
      const abs = resolve(publicDir, entry.path.replace(/^\//, ""));
      expect(existsSync(abs), `Falta ativo: ${entry.path}`).toBe(true);
      const digest = createHash("sha256").update(readFileSync(abs)).digest("hex");
      expect(digest).toBe(entry.sha256);
    }
  });

  it("renderiza interface limpa com Laboratório V2 (6 expressões + 6 poses + dourada) e modal 7 símbolos", () => {
    const lynxSpec = ORIGINAL_FORTUNE_DEMOS.find((d) => d.slug === "guardian-lynx")!;
    render(<GuardianLynxExperience spec={lynxSpec} />);

    const surface = screen.getByTestId("guardian-lynx-stage-root");
    const visibleText = surface.textContent ?? "";
    for (const forbidden of FORBIDDEN_DASHBOARD_STRINGS) {
      expect(visibleText).not.toContain(forbidden);
    }

    expect(visibleText).toContain("DEMO FICTÍCIA");
    expect(screen.getByTestId("lab-credits-counter").textContent).toContain("1.000,00");
    expect(screen.getByTestId("lab-spin-btn")).toBeTruthy();

    fireEvent.click(screen.getByTestId("lynx-lab-btn"));
    const drawer = screen.getByTestId("lynx-lab-drawer");
    expect(drawer).toBeTruthy();
    for (const exp of LYNX_EXPRESSIONS) {
      expect(screen.getByTestId(`lynx-exp-${exp.id}`)).toBeTruthy();
    }
    for (const pose of LYNX_POSES) {
      expect(screen.getByTestId(`lynx-pose-${pose.id}`)).toBeTruthy();
    }
    fireEvent.click(screen.getByTestId("lynx-exp-roar"));
    expect(screen.getByTestId("lynx-scene-phase").textContent).toBe("PREPARE");
    fireEvent.click(screen.getByTestId("lynx-golden-toggle"));
    expect(screen.getByTestId("lynx-golden-toggle").getAttribute("aria-pressed")).toBe("true");
    fireEvent.click(screen.getByRole("button", { name: "Fechar laboratório de atuação" }));

    fireEvent.click(screen.getByTestId("lynx-info-btn"));
    const modal = screen.getByTestId("lab-info-modal");
    expect(modal).toBeTruthy();
    for (const sym of LYNX_SYMBOLS) {
      expect(modal.textContent).toContain(sym.name);
    }
    expect(modal.textContent).toContain("5 Linhas de Leitura (3×3)");
    fireEvent.click(screen.getByRole("button", { name: "Fechar informações" }));

    fireEvent.click(screen.getByTestId("lynx-summary-btn"));
    expect(screen.getByTestId("neutral-result-overlay-14d2")).toBeTruthy();
  });
});
