import type {
  AdapterResourceUsage,
  AuthoritativeSummary,
  EventBookV1,
  HighlightOutcomeOp,
  MotionDispatchPayload,
  MountContext,
  PayoutBannerViewModel,
  PresentationSpec,
  RendererAdapter,
  RevealResultOp,
  RoundCompleteOp,
  SceneProfile,
  StagePrepareOp,
  StageSnapshot,
} from "../sdk-bridge/contracts";

function deepFreeze<T>(value: T): T {
  if (!value || typeof value !== "object") return value;
  const clone = structuredClone(value);
  const rec = (node: unknown): void => {
    if (!node || typeof node !== "object" || Object.isFrozen(node)) return;
    Object.freeze(node);
    for (const v of Object.values(node as Record<string, unknown>)) rec(v);
  };
  rec(clone);
  return clone;
}

function escapeXml(str: string): string {
  return str
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

export abstract class BaseEmeraldAdapter<K extends "svg_dom" | "pixi_webgl">
  implements RendererAdapter
{
  readonly adapterName: string;
  readonly adapterKind: K;
  protected readonly supportedScene: SceneProfile;
  protected readonly onSync?: (snap: StageSnapshot) => void;

  protected phase = "IDLE";
  protected reducedMotion = false;
  protected ariaLiveText = "";
  protected highlightTargets: readonly string[] = [];
  protected payoutBanner: Readonly<PayoutBannerViewModel> | null = null;
  protected summary: Readonly<AuthoritativeSummary> | null = null;
  protected cancelledPreReveal = false;
  protected interruptedFinalized = false;

  protected activeTextures = 0;
  protected activeTickers = 0;
  protected activeNodes = 0;
  protected disposed = false;
  protected disposeCalls = 0;

  private _webglContextLost = false;
  private _assetLoadFailed = false;

  constructor(
    adapterName: string,
    adapterKind: K,
    supportedScene: SceneProfile,
    onSync?: (snap: StageSnapshot) => void,
  ) {
    this.adapterName = adapterName;
    this.adapterKind = adapterKind;
    this.supportedScene = supportedScene;
    this.onSync = onSync;
  }

  get webglContextLost(): boolean {
    return this._webglContextLost;
  }

  supports(spec: Readonly<PresentationSpec>): boolean {
    return spec.scene_profile === this.supportedScene;
  }

  simulateContextLoss(): void {
    this._webglContextLost = true;
  }

  simulateAssetFailure(): void {
    this._assetLoadFailed = true;
  }

  resetFaultFlags(): void {
    this._webglContextLost = false;
    this._assetLoadFailed = false;
  }

  reportGpuResources(textures: number, tickers: number): void {
    if (this.disposed) return;
    this.activeTextures = Math.max(0, textures);
    this.activeTickers = Math.max(0, tickers);
  }

  private assertOperational(): void {
    if (this.disposed) throw new Error(`${this.adapterName} já descartado.`);
    if (this._webglContextLost) throw new Error(`${this.adapterName}: perda de contexto WebGL (webglcontextlost).`);
    if (this._assetLoadFailed) throw new Error(`${this.adapterName}: falha simulada de carregamento de assets.`);
  }

  private emitSync(): void {
    this.onSync?.(this.getSnapshot());
  }

  mount(ctx: Readonly<MountContext>): void {
    this.disposed = false;
    this.assertOperational();
    this.reducedMotion = ctx.reducedMotion;
    this.phase = "MOUNTED";
    this.activeNodes = 1;
    this.emitSync();
  }

  onStagePrepare(_op: Readonly<StagePrepareOp>, _book: Readonly<EventBookV1>): void {
    this.assertOperational();
    this.phase = "PREPARING";
    this.cancelledPreReveal = false;
    this.interruptedFinalized = false;
    this.highlightTargets = [];
    this.payoutBanner = null;
    this.summary = null;
    this.ariaLiveText = "";
    this.emitSync();
  }

  onMotionStart(ctx: Readonly<MotionDispatchPayload>): void {
    this.assertOperational();
    this.reducedMotion = ctx.reducedMotionApplied;
    this.phase = "PLAYING";
    this.activeTickers = ctx.reducedMotionApplied ? 0 : 1;
    this.emitSync();
  }

  onRevealResult(op: Readonly<RevealResultOp>, book: Readonly<EventBookV1>): void {
    this.assertOperational();
    this.phase = "REVEALING";
    this.ariaLiveText = op.accessible_text;
    this.summary = book.authoritative_summary;
    this.activeTickers = 0;
    this.emitSync();
  }

  onHighlightOutcome(op: Readonly<HighlightOutcomeOp>): void {
    this.assertOperational();
    this.highlightTargets = [...op.targets];
    this.emitSync();
  }

  onPayoutBanner(vm: Readonly<PayoutBannerViewModel>): void {
    this.assertOperational();
    this.payoutBanner = vm;
    this.emitSync();
  }

  onRoundComplete(op: Readonly<RoundCompleteOp>, summary: Readonly<AuthoritativeSummary>): void {
    this.assertOperational();
    this.summary = summary;
    this.phase = op.final_state;
    this.activeTickers = 0;
    this.emitSync();
  }

  onCancel(_reason: string, preReveal: boolean, summary: Readonly<AuthoritativeSummary>): void {
    this.cancelledPreReveal = preReveal;
    this.summary = preReveal ? null : summary;
    this.phase = preReveal ? "CANCELLED" : "SNAPPED_FINAL";
    this.activeTickers = 0;
    if (!preReveal) this.ariaLiveText = `Resultado preservado: ${summary.value}.`;
    this.emitSync();
  }

  onInterrupt(_reason: string, summary: Readonly<AuthoritativeSummary>): void {
    this.interruptedFinalized = true;
    this.summary = summary;
    this.phase = "INTERRUPTED";
    this.activeTickers = 0;
    this.ariaLiveText = `Apresentação interrompida; resultado autoritativo: ${summary.value}.`;
    this.emitSync();
  }

  dispose(): void {
    this.disposeCalls++;
    if (this.disposed) return;
    this.disposed = true;
    this.activeTextures = 0;
    this.activeTickers = 0;
    this.activeNodes = 0;
  }

  getResourceUsage(): AdapterResourceUsage {
    return Object.freeze({
      activeTextures: this.activeTextures,
      activeTickers: this.activeTickers,
      activeNodes: this.activeNodes,
      disposed: this.disposed,
      disposeCalls: this.disposeCalls,
    });
  }

  getSnapshot(): StageSnapshot {
    return deepFreeze({
      adapterName: this.adapterName,
      adapterKind: this.adapterKind,
      sceneProfile: this.supportedScene,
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

  renderSvgMarkup(): string {
    const label = escapeXml(this.summary?.value ?? this.phase);
    return `<svg data-emerald-adapter="${escapeXml(this.adapterName)}" aria-label="${label}"></svg>`;
  }

  renderAccessibleAnnouncement(): string {
    return this.ariaLiveText;
  }
}
