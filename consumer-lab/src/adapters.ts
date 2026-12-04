import { ConsumerError, ConsumerErrorCode, deepFreezeClone } from "./errors.ts";
import type {
  MotionDispatchPayload,
  OpDispatchTarget,
  PayoutBannerViewModel,
} from "./dispatcher.ts";
import type {
  AuthoritativeSummary,
  EventBook,
  HighlightOutcomeOp,
  OpKind,
  PresentationSpec,
  RevealResultOp,
  RoundCompleteOp,
  SceneProfile,
  StagePrepareOp,
} from "./types.ts";

export interface MountContext {
  readonly sceneProfile: SceneProfile;
  readonly reducedMotion: boolean;
  readonly minTouchTargetPx: number;
  readonly assetBundleId: string;
}

export interface AdapterResourceUsage {
  readonly activeTextures: number;
  readonly activeTickers: number;
  readonly activeNodes: number;
  readonly disposed: boolean;
  readonly disposeCalls: number;
}

export interface StageSnapshot {
  readonly adapterName: string;
  readonly adapterKind: "test" | "svg_dom" | "pixi_webgl";
  readonly sceneProfile: SceneProfile | null;
  readonly phase: string;
  readonly reducedMotion: boolean;
  readonly ariaLiveText: string;
  readonly highlightTargets: readonly string[];
  readonly payoutBanner: Readonly<PayoutBannerViewModel> | null;
  readonly authoritativeSummary: Readonly<AuthoritativeSummary> | null;
  readonly cancelledPreReveal: boolean;
  readonly interruptedFinalized: boolean;
}

export interface RendererAdapter extends OpDispatchTarget {
  readonly adapterName: string;
  readonly adapterKind: "test" | "svg_dom" | "pixi_webgl";
  supports(spec: Readonly<PresentationSpec>): boolean;
  mount(ctx: Readonly<MountContext>): Promise<void> | void;
  onCancel(reason: string, preReveal: boolean, summary: Readonly<AuthoritativeSummary>): Promise<void> | void;
  onInterrupt(reason: string, summary: Readonly<AuthoritativeSummary>): Promise<void> | void;
  dispose(): Promise<void> | void;
  getResourceUsage(): AdapterResourceUsage;
  getSnapshot(): StageSnapshot;
}

export interface SVGAdapter extends RendererAdapter {
  readonly adapterKind: "svg_dom";
  renderSvgMarkup(): string;
}

export interface DOMAdapter extends RendererAdapter {
  readonly adapterKind: "svg_dom";
  renderAccessibleAnnouncement(): string;
}

export interface PixiAdapter extends RendererAdapter {
  readonly adapterKind: "pixi_webgl";
  readonly webglContextLost: boolean;
  simulateContextLoss(): void;
}

export interface RecordingAdapterOptions {
  readonly name?: string;
  readonly failOnOp?: OpKind | "mount";
}

class BaseMemoryAdapter<K extends "test" | "svg_dom" | "pixi_webgl"> implements RendererAdapter {
  readonly adapterName: string;
  readonly adapterKind: K;
  readonly recordedOps: OpKind[] = [];
  private failOnOp: OpKind | "mount" | undefined;
  private sceneProfile: SceneProfile | null = null;
  private phase = "IDLE";
  private reducedMotion = false;
  private ariaLiveText = "";
  private highlightTargets: readonly string[] = [];
  private payoutBanner: Readonly<PayoutBannerViewModel> | null = null;
  private summary: Readonly<AuthoritativeSummary> | null = null;
  private cancelledPreReveal = false;
  private interruptedFinalized = false;
  private activeNodes = 0;
  private disposed = false;
  private disposeCalls = 0;

  constructor(adapterKind: K, options: RecordingAdapterOptions = {}) {
    this.adapterKind = adapterKind;
    this.adapterName = options.name ?? "BaseMemoryAdapter";
    this.failOnOp = options.failOnOp;
  }

  supports(_spec: Readonly<PresentationSpec>): boolean {
    return true;
  }

  private assertUsable(op: OpKind | "mount"): void {
    if (this.disposed) {
      throw new ConsumerError(ConsumerErrorCode.DISPOSED, `${this.adapterName} ja descartado`);
    }
    if (this.failOnOp === op) {
      throw new ConsumerError(ConsumerErrorCode.RENDERER_ERROR, `falha simulada do renderer em ${op}`);
    }
  }

  mount(ctx: Readonly<MountContext>): void {
    this.assertUsable("mount");
    this.sceneProfile = ctx.sceneProfile;
    this.reducedMotion = ctx.reducedMotion;
    this.phase = "MOUNTED";
    this.activeNodes = 1;
  }

  onStagePrepare(op: Readonly<StagePrepareOp>, book: Readonly<EventBook>): void {
    this.assertUsable(op.kind);
    this.recordedOps.push(op.kind);
    this.sceneProfile = book.presentation.scene_profile;
    this.phase = "PREPARING";
    this.cancelledPreReveal = false;
    this.interruptedFinalized = false;
    this.highlightTargets = [];
    this.payoutBanner = null;
    this.summary = null;
    this.ariaLiveText = "";
  }

  onMotionStart(ctx: Readonly<MotionDispatchPayload>): void {
    this.assertUsable(ctx.op.kind);
    this.recordedOps.push(ctx.op.kind);
    this.reducedMotion = ctx.reducedMotionApplied;
    this.phase = "PLAYING";
  }

  onRevealResult(op: Readonly<RevealResultOp>, book: Readonly<EventBook>): void {
    this.assertUsable(op.kind);
    this.recordedOps.push(op.kind);
    this.phase = "REVEALING";
    this.ariaLiveText = op.accessible_text;
    this.summary = book.authoritative_summary;
  }

  onHighlightOutcome(op: Readonly<HighlightOutcomeOp>): void {
    this.assertUsable(op.kind);
    this.recordedOps.push(op.kind);
    this.highlightTargets = [...op.targets];
  }

  onPayoutBanner(vm: Readonly<PayoutBannerViewModel>): void {
    this.assertUsable(vm.op.kind);
    this.recordedOps.push(vm.op.kind);
    this.payoutBanner = vm;
  }

  onRoundComplete(op: Readonly<RoundCompleteOp>, summary: Readonly<AuthoritativeSummary>): void {
    this.assertUsable(op.kind);
    this.recordedOps.push(op.kind);
    this.summary = summary;
    this.phase = op.final_state;
  }

  onCancel(_reason: string, preReveal: boolean, summary: Readonly<AuthoritativeSummary>): void {
    this.cancelledPreReveal = preReveal;
    this.summary = preReveal ? null : summary;
    this.phase = preReveal ? "CANCELLED" : "SNAPPED_FINAL";
    if (!preReveal) {
      this.ariaLiveText = `Resultado final preservado: ${summary.value}.`;
    }
  }

  onInterrupt(_reason: string, summary: Readonly<AuthoritativeSummary>): void {
    this.interruptedFinalized = true;
    this.summary = summary;
    this.phase = "INTERRUPTED";
    this.ariaLiveText = `Apresentacao interrompida; resultado autoritativo: ${summary.value}.`;
  }

  dispose(): void {
    this.disposeCalls++;
    if (this.disposed) {
      return;
    }
    this.disposed = true;
    this.activeNodes = 0;
  }

  getResourceUsage(): AdapterResourceUsage {
    return Object.freeze({
      activeTextures: 0,
      activeTickers: 0,
      activeNodes: this.activeNodes,
      disposed: this.disposed,
      disposeCalls: this.disposeCalls,
    });
  }

  getSnapshot(): StageSnapshot {
    return deepFreezeClone({
      adapterName: this.adapterName,
      adapterKind: this.adapterKind,
      sceneProfile: this.sceneProfile,
      phase: this.phase,
      reducedMotion: this.reducedMotion,
      ariaLiveText: this.ariaLiveText,
      highlightTargets: this.highlightTargets,
      payoutBanner: this.payoutBanner,
      authoritativeSummary: this.summary,
      cancelledPreReveal: this.cancelledPreReveal,
      interruptedFinalized: this.interruptedFinalized,
    });
  }
}

function escapeXmlText(input: string): string {
  return input
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}

/**
 * Adaptador determinístico em memória para testes unitários, PBT, falhas e concorrência.
 */
export class RecordingTestAdapter extends BaseMemoryAdapter<"test"> {
  constructor(options: RecordingAdapterOptions = {}) {
    super("test", { name: options.name ?? "RecordingTestAdapter", ...(options.failOnOp ? { failOnOp: options.failOnOp } : {}) });
  }
}

/**
 * Adaptador de referência SVG/DOM acessível (sem UI artística definitiva nem DOM real).
 */
export class ReferenceDOMSVGAdapter extends BaseMemoryAdapter<"svg_dom"> implements SVGAdapter, DOMAdapter {
  constructor() {
    super("svg_dom", { name: "ReferenceDOMSVGAdapter" });
  }

  override supports(spec: Readonly<PresentationSpec>): boolean {
    return spec.renderer_kind === "svg_dom" || spec.fallback_renderer === "svg_dom";
  }

  renderAccessibleAnnouncement(): string {
    return this.getSnapshot().ariaLiveText;
  }

  renderSvgMarkup(): string {
    const snap = this.getSnapshot();
    const label = escapeXmlText(snap.authoritativeSummary?.value ?? snap.phase);
    const theme = "#0B3B2E"; // Esmeralda Classica ref token
    return `<svg data-profile="${snap.sceneProfile ?? "none"}" role="img" aria-label="${label}"><rect fill="${theme}" width="100%" height="100%"/><text>${label}</text></svg>`;
  }
}

/**
 * Stub mínimo de PixiAdapter com simulação de texturas, ticker e perda de contexto WebGL.
 */
export class ReferencePixiStubAdapter extends BaseMemoryAdapter<"pixi_webgl"> implements PixiAdapter {
  private textures = 0;
  private tickers = 0;
  private contextLost = false;

  constructor(options: RecordingAdapterOptions = {}) {
    super("pixi_webgl", { name: options.name ?? "ReferencePixiStubAdapter", ...(options.failOnOp ? { failOnOp: options.failOnOp } : {}) });
  }

  get webglContextLost(): boolean {
    return this.contextLost;
  }

  override supports(spec: Readonly<PresentationSpec>): boolean {
    return spec.renderer_kind === "pixi_webgl" && !this.contextLost;
  }

  simulateContextLoss(): void {
    this.contextLost = true;
    this.textures = 0;
    this.tickers = 0;
  }

  override mount(ctx: Readonly<MountContext>): void {
    if (this.contextLost) {
      throw new ConsumerError(ConsumerErrorCode.RENDERER_ERROR, "webglcontextlost ativo");
    }
    super.mount(ctx);
    this.textures = 3;
  }

  override onMotionStart(ctx: Readonly<MotionDispatchPayload>): void {
    if (this.contextLost) {
      throw new ConsumerError(ConsumerErrorCode.RENDERER_ERROR, "webglcontextlost durante motion_start");
    }
    this.tickers = 1;
    super.onMotionStart(ctx);
  }

  override onRoundComplete(op: Readonly<RoundCompleteOp>, summary: Readonly<AuthoritativeSummary>): void {
    this.tickers = 0;
    super.onRoundComplete(op, summary);
  }

  override onCancel(reason: string, preReveal: boolean, summary: Readonly<AuthoritativeSummary>): void {
    this.tickers = 0;
    super.onCancel(reason, preReveal, summary);
  }

  override onInterrupt(reason: string, summary: Readonly<AuthoritativeSummary>): void {
    this.tickers = 0;
    super.onInterrupt(reason, summary);
  }

  override dispose(): void {
    this.textures = 0;
    this.tickers = 0;
    super.dispose();
  }

  override getResourceUsage(): AdapterResourceUsage {
    const base = super.getResourceUsage();
    return Object.freeze({
      ...base,
      activeTextures: this.textures,
      activeTickers: this.tickers,
    });
  }
}
