import type { DOMAdapter, PixiAdapter, PresentationModelId, RendererAdapter, SVGAdapter, StageSnapshot } from "../sdk-bridge/contracts";
import { BaseEmeraldAdapter } from "./base-emerald-adapter";

export class EmeraldRoulettePixiAdapter extends BaseEmeraldAdapter<"pixi_webgl"> implements PixiAdapter {
  constructor(onSync?: (snap: StageSnapshot) => void) {
    super("EmeraldRoulettePixiAdapter", "pixi_webgl", "european_roulette", onSync);
  }
}

export class EmeraldRouletteSvgAdapter extends BaseEmeraldAdapter<"svg_dom"> implements SVGAdapter, DOMAdapter {
  constructor(onSync?: (snap: StageSnapshot) => void) {
    super("EmeraldRouletteSvgAdapter", "svg_dom", "european_roulette", onSync);
  }
}

export class EmeraldSlotsPixiAdapter extends BaseEmeraldAdapter<"pixi_webgl"> implements PixiAdapter {
  constructor(onSync?: (snap: StageSnapshot) => void) {
    super("EmeraldSlotsPixiAdapter", "pixi_webgl", "slots_3x1", onSync);
  }
}

export class EmeraldSlotsSvgAdapter extends BaseEmeraldAdapter<"svg_dom"> implements SVGAdapter, DOMAdapter {
  constructor(onSync?: (snap: StageSnapshot) => void) {
    super("EmeraldSlotsSvgAdapter", "svg_dom", "slots_3x1", onSync);
  }
}

export class EmeraldDiceSvgAdapter extends BaseEmeraldAdapter<"svg_dom"> implements SVGAdapter, DOMAdapter {
  constructor(onSync?: (snap: StageSnapshot) => void) {
    super("EmeraldDiceSvgAdapter", "svg_dom", "dice_d6", onSync);
  }
}

export class EmeraldDiceTextAdapter extends BaseEmeraldAdapter<"svg_dom"> implements SVGAdapter, DOMAdapter {
  constructor(onSync?: (snap: StageSnapshot) => void) {
    super("EmeraldDiceTextAdapter", "svg_dom", "dice_d6", onSync);
  }
}

export class EmeraldCoinSvgAdapter extends BaseEmeraldAdapter<"svg_dom"> implements SVGAdapter, DOMAdapter {
  constructor(onSync?: (snap: StageSnapshot) => void) {
    super("EmeraldCoinSvgAdapter", "svg_dom", "coin_toss", onSync);
  }
}

export class EmeraldCoinTextAdapter extends BaseEmeraldAdapter<"svg_dom"> implements SVGAdapter, DOMAdapter {
  constructor(onSync?: (snap: StageSnapshot) => void) {
    super("EmeraldCoinTextAdapter", "svg_dom", "coin_toss", onSync);
  }
}

export class EmeraldPlinkoSvgAdapter extends BaseEmeraldAdapter<"svg_dom"> implements SVGAdapter, DOMAdapter {
  constructor(onSync?: (snap: StageSnapshot) => void) {
    super("EmeraldPlinkoSvgAdapter", "svg_dom", "plinko_8", onSync);
  }
}

export class EmeraldPlinkoTextAdapter extends BaseEmeraldAdapter<"svg_dom"> implements SVGAdapter, DOMAdapter {
  constructor(onSync?: (snap: StageSnapshot) => void) {
    super("EmeraldPlinkoTextAdapter", "svg_dom", "plinko_8", onSync);
  }
}

export class EmeraldLimboSvgAdapter extends BaseEmeraldAdapter<"svg_dom"> implements SVGAdapter, DOMAdapter {
  constructor(onSync?: (snap: StageSnapshot) => void) {
    super("EmeraldLimboSvgAdapter", "svg_dom", "limbo_target", onSync);
  }
}

export class EmeraldLimboTextAdapter extends BaseEmeraldAdapter<"svg_dom"> implements SVGAdapter, DOMAdapter {
  constructor(onSync?: (snap: StageSnapshot) => void) {
    super("EmeraldLimboTextAdapter", "svg_dom", "limbo_target", onSync);
  }
}

export interface StageAdapterPair {
  primary: RendererAdapter;
  fallback: SVGAdapter | DOMAdapter;
}

export function createStageAdapterPair(
  modelId: PresentationModelId,
  onSync?: (snap: StageSnapshot) => void,
): StageAdapterPair {
  switch (modelId) {
    case "roulette_eu":
      return {
        primary: new EmeraldRoulettePixiAdapter(onSync),
        fallback: new EmeraldRouletteSvgAdapter(onSync),
      };
    case "slots_3x1":
      return {
        primary: new EmeraldSlotsPixiAdapter(onSync),
        fallback: new EmeraldSlotsSvgAdapter(onSync),
      };
    case "dice":
      return {
        primary: new EmeraldDiceSvgAdapter(onSync),
        fallback: new EmeraldDiceTextAdapter(onSync),
      };
    case "coinflip":
      return {
        primary: new EmeraldCoinSvgAdapter(onSync),
        fallback: new EmeraldCoinTextAdapter(onSync),
      };
    case "plinko":
      return {
        primary: new EmeraldPlinkoSvgAdapter(onSync),
        fallback: new EmeraldPlinkoTextAdapter(onSync),
      };
    case "limbo":
      return {
        primary: new EmeraldLimboSvgAdapter(onSync),
        fallback: new EmeraldLimboTextAdapter(onSync),
      };
  }
}
