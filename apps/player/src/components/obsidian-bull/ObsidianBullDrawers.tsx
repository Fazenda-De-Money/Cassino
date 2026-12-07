"use client";

import { PlusCircle, X } from "lucide-react";
import { useEffect, useState } from "react";
import { FORTUNE_343_THEMES, type Fortune343ThemeId } from "@/lib/obsidian-bull/fortune-343-themes";
import { formatFcredMinor } from "@/lib/presentation/validate-event-book";
import { BULL_STAKE_STEPS_MINOR, type BullDrawerTab } from "./ObsidianBullControlConsole";

export interface AutoSpinConfig {
  readonly count: number;
  readonly stopOnDecreaseMinor: number;
  readonly stopOnIncreaseMinor: number;
  readonly stopOnSingleWinMinor: number;
}

export interface BullHistoryEntry {
  readonly id: string;
  readonly timestampLabel: string;
  readonly stakeMinor: number;
  readonly payoutMinor: number;
  readonly multiplierX100: number;
  readonly winningLinesCount: number;
  readonly goldenForge: boolean;
  readonly won: boolean;
}

export interface DrawerGameOverride {
  readonly titlePaytable: string;
  readonly paytableBanner: string;
  readonly rulesIntro: string;
  readonly spinRuleDesc: string;
  readonly historyHighTag: string;
  readonly symbols: readonly {
    readonly id: string;
    readonly name: string;
    readonly tierLabel: string;
    readonly lineMultiplierX100: number;
    readonly webpSrc: string;
  }[];
}

export interface ObsidianBullDrawersProps {
  readonly themeId?: Fortune343ThemeId;
  readonly override?: DrawerGameOverride;
  readonly activeTab: BullDrawerTab;
  readonly balanceMinor: number;
  readonly stakeMinor: number;
  readonly history: readonly BullHistoryEntry[];
  readonly reducedMotion: boolean;
  readonly fallbackActive: boolean;
  readonly onClose: () => void;
  readonly onRefill: () => void;
  readonly onSelectStake: (stakeMinor: number) => void;
  readonly onStartAuto: (config: AutoSpinConfig) => void;
  readonly onToggleReducedMotion: () => void;
  readonly onToggleFallback: () => void;
}

const AUTO_COUNTS = [10, 30, 50, 80, 100] as const;

const CONTROL_GUIDE_ITEMS = [
  { name: "GIRAR / <Espaço>", desc: "Inicia o giro 3-4-3. Toque no palco ou aperte Espaço durante o giro para parada rápida; segure Espaço para giros contínuos." },
  { name: "PARAR AUTO", desc: "Quando o Auto Spin estiver ativo, o botão central mostra os giros restantes; toque para interromper." },
  { name: "− / +", desc: "Diminui ou aumenta o valor da aposta por rodada." },
  { name: "TURBO", desc: "Ativa ou desativa o modo acelerado, reduzindo a duração de rotação dos cilindros." },
  { name: "AUTO", desc: "Configura quantidade de giros automáticos (10 a 100) e limites opcionais de parada." },
  { name: "CARTEIRA / APOSTA / PRÊMIO", desc: "Pílulas superiores para recarregar saldo FCRED, selecionar aposta máxima ou abrir o histórico." },
  { name: "MENU (☰)", desc: "Acessa Som, Tabela de Pagamentos, Regras detalhadas e Histórico da sessão." },
] as const;

const DRAWER_TITLES: Record<Exclude<BullDrawerTab, null>, string> = {
  wallet: "Carteira FCRED",
  bet: "Opções de Aposta",
  auto: "Configurar Auto Spin",
  paytable: "Tabela de Pagamentos · 3-4-3",
  rules: "Regras e Funções dos Botões",
  history: "Histórico da Sessão",
};

export function ObsidianBullDrawers({
  themeId = "obsidian-bull",
  override,
  activeTab,
  balanceMinor,
  stakeMinor,
  history,
  reducedMotion,
  fallbackActive,
  onClose,
  onRefill,
  onSelectStake,
  onStartAuto,
  onToggleReducedMotion,
  onToggleFallback,
}: ObsidianBullDrawersProps) {
  const [autoCount, setAutoCount] = useState<number>(30);
  const [showMoreAuto, setShowMoreAuto] = useState(false);
  const [decLimitF, setDecLimitF] = useState("");
  const [incLimitF, setIncLimitF] = useState("");
  const [winLimitF, setWinLimitF] = useState("");

  useEffect(() => {
    if (!activeTab) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [activeTab, onClose]);

  if (!activeTab) return null;

  const theme = FORTUNE_343_THEMES[themeId];
  const symbolsList = override?.symbols ?? theme.symbols;
  const rulesIntro = override?.rulesIntro ?? theme.copy.rulesIntro;
  const highTag = override?.historyHighTag ?? theme.copy.historyHighTag;
  const drawerTitle = activeTab === "paytable" && override ? override.titlePaytable : DRAWER_TITLES[activeTab];
  const guideItems = override
    ? [{ name: "GIRAR / <Espaço>", desc: override.spinRuleDesc }, ...CONTROL_GUIDE_ITEMS.slice(1)]
    : CONTROL_GUIDE_ITEMS;
  const parseMinor = (raw: string) => {
    const val = Number(raw.replace(",", "."));
    return Number.isFinite(val) && val > 0 ? Math.round(val * 100) : 0;
  };

  return (
    <div
      className="absolute inset-0 z-50 flex items-end justify-center bg-black/75 p-2 sm:p-3"
      onClick={(e) => {
        e.stopPropagation();
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="bull-drawer-title"
        data-testid={`bull-drawer-${activeTab}`}
        className="flex max-h-[82%] w-full flex-col overflow-hidden rounded-2xl border-2 border-[#d4a448]/75 bg-[#091811] text-[#f8fafc] shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-[#224634] px-4 py-3">
          <h2 id="bull-drawer-title" className="text-base font-extrabold text-[#fde047]">
            {drawerTitle}
          </h2>
          <button
            type="button"
            data-testid="bull-drawer-close-btn"
            aria-label="Fechar painel"
            onClick={onClose}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-full border border-[#2f5a44] bg-[#10261b] text-[#f8fafc] hover:border-[#fde047]"
          >
            <X aria-hidden="true" className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-3 overflow-y-auto p-4 text-sm">
          {activeTab === "wallet" && (
            <div className="space-y-4">
              <div className="rounded-2xl border border-[#244835] bg-[#0e2218] p-4 text-center">
                <p className="text-xs font-bold uppercase tracking-wider text-[#cbd5e1]">Saldo Fictício Disponível</p>
                <p className="mt-1 font-mono text-2xl font-black text-[#4ade80]">
                  {formatFcredMinor(balanceMinor)}
                </p>
              </div>
              <button
                type="button"
                data-testid="bull-wallet-refill-btn"
                onClick={onRefill}
                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#15803d] px-4 text-sm font-black text-white hover:bg-[#166534]"
              >
                <PlusCircle aria-hidden="true" className="h-4 w-4" />
                Recarregar +1.000,00 FCRED
              </button>
              <p className="text-xs text-[#94a3b8]">
                Créditos exclusivamente fictícios (FCRED) compartilhados na sessão local sem valor monetário real.
              </p>
            </div>
          )}

          {activeTab === "bet" && (
            <div className="space-y-3">
              <p className="text-xs text-[#cbd5e1]">
                Aposta selecionada: <strong className="font-mono text-[#fde047]">{formatFcredMinor(stakeMinor)}</strong>
              </p>
              <div className="grid grid-cols-3 gap-2">
                {BULL_STAKE_STEPS_MINOR.map((step) => {
                  const active = stakeMinor === step;
                  return (
                    <button
                      key={step}
                      type="button"
                      data-testid={`bull-bet-step-${step}`}
                      onClick={() => {
                        onSelectStake(step);
                        onClose();
                      }}
                      className={`min-h-11 rounded-xl border font-mono text-xs font-black tabular-nums ${
                        active
                          ? "border-[#fde047] bg-[#16422b] text-[#fde047]"
                          : "border-[#244835] bg-[#0e2218] text-[#e2e8f0] hover:border-[#4ade80]"
                      }`}
                    >
                      {formatFcredMinor(step).replace(" FCRED", " F")}
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                data-testid="bull-max-bet-btn"
                onClick={() => {
                  onSelectStake(BULL_STAKE_STEPS_MINOR[BULL_STAKE_STEPS_MINOR.length - 1]);
                  onClose();
                }}
                className="min-h-11 w-full rounded-xl border border-[#fde047]/65 bg-[#3b290a] px-4 text-xs font-black tracking-wide text-[#fde047] hover:bg-[#52390e]"
              >
                APOSTA MÁXIMA ({formatFcredMinor(BULL_STAKE_STEPS_MINOR[BULL_STAKE_STEPS_MINOR.length - 1])})
              </button>
            </div>
          )}

          {activeTab === "auto" && (
            <div className="space-y-3">
              <p className="text-xs font-bold uppercase tracking-wider text-[#cbd5e1]">Quantidade de Giros</p>
              <div className="grid grid-cols-5 gap-2">
                {AUTO_COUNTS.map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    data-testid={`bull-auto-count-${cnt}`}
                    onClick={() => setAutoCount(cnt)}
                    className={`min-h-11 rounded-xl border font-mono text-sm font-black ${
                      autoCount === cnt
                        ? "border-[#fde047] bg-[#16422b] text-[#fde047]"
                        : "border-[#244835] bg-[#0e2218] text-[#e2e8f0]"
                    }`}
                  >
                    {cnt}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setShowMoreAuto((v) => !v)}
                className="flex min-h-10 w-full items-center justify-between rounded-xl border border-[#244835] bg-[#0e2218] px-3 text-xs font-bold text-[#fde68a]"
              >
                <span>Mais opções de parada</span>
                <span>{showMoreAuto ? "Ocultar" : "Exibir"}</span>
              </button>

              {showMoreAuto && (
                <div className="space-y-2 rounded-2xl border border-[#244835] bg-[#0c1d14] p-3 text-xs">
                  <label className="block space-y-1">
                    <span className="font-semibold text-[#cbd5e1]">Parar se saldo diminuir em (FCRED):</span>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      placeholder="Ex.: 100"
                      value={decLimitF}
                      onChange={(e) => setDecLimitF(e.target.value)}
                      className="min-h-10 w-full rounded-lg border border-[#2f5a44] bg-[#08150f] px-3 text-sm text-[#f8fafc]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-semibold text-[#cbd5e1]">Parar se saldo aumentar em (FCRED):</span>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      placeholder="Ex.: 200"
                      value={incLimitF}
                      onChange={(e) => setIncLimitF(e.target.value)}
                      className="min-h-10 w-full rounded-lg border border-[#2f5a44] bg-[#08150f] px-3 text-sm text-[#f8fafc]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="font-semibold text-[#cbd5e1]">Parar se prêmio único exceder (FCRED):</span>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      placeholder="Ex.: 150"
                      value={winLimitF}
                      onChange={(e) => setWinLimitF(e.target.value)}
                      className="min-h-10 w-full rounded-lg border border-[#2f5a44] bg-[#08150f] px-3 text-sm text-[#f8fafc]"
                    />
                  </label>
                </div>
              )}

              <button
                type="button"
                data-testid="bull-start-auto-btn"
                onClick={() => {
                  onStartAuto({
                    count: autoCount,
                    stopOnDecreaseMinor: parseMinor(decLimitF),
                    stopOnIncreaseMinor: parseMinor(incLimitF),
                    stopOnSingleWinMinor: parseMinor(winLimitF),
                  });
                  onClose();
                }}
                className="flex min-h-12 w-full items-center justify-center rounded-xl bg-[#15803d] px-4 text-sm font-black text-white hover:bg-[#166534]"
              >
                Iniciar Auto Spin ({autoCount} giros)
              </button>
            </div>
          )}

          {activeTab === "paytable" && (
            <div className="space-y-2.5">
              <div className="rounded-xl border border-[#d4a448]/45 bg-[#122b1e] p-2.5 text-xs text-[#fde68a]">
                {override ? (
                  override.paytableBanner
                ) : (
                  <>
                    <strong>{highTag} (15%):</strong> {theme.copy.highEventDesc}{" "}
                    <strong>Tabuleiro Cheio:</strong> multiplica todos os ganhos por <strong>×2</strong>.
                  </>
                )}
              </div>
              <div className="space-y-1.5">
                {symbolsList.map((sym) => (
                  <div
                    key={sym.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#244835] bg-[#0e2218] px-3 py-2"
                  >
                    <div className="flex items-center gap-2.5">
                      <svg viewBox="0 0 40 40" className="h-9 w-9 shrink-0">
                        <image href={sym.webpSrc} x="0" y="0" width="40" height="40" preserveAspectRatio="xMidYMid meet" />
                      </svg>
                      <div>
                        <p className="text-xs font-extrabold text-[#f8fafc]">{sym.name}</p>
                        <p className="text-[11px] text-[#94a3b8]">{sym.tierLabel}</p>
                      </div>
                    </div>
                    <span className="font-mono text-sm font-black text-[#fde047]">
                      {(sym.lineMultiplierX100 / 100).toFixed(1).replace(".", ",")}×
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {activeTab === "rules" && (
            <div className="space-y-3 text-xs">
              <div className="rounded-2xl border border-[#244835] bg-[#0e2218] p-3 leading-relaxed text-[#e2e8f0]">
                <p>
                  {rulesIntro} Sorteios auditáveis via CSPRNG em{" "}
                  <code className="font-mono text-[#fde68a]">/api/play/arcade</code>.
                </p>
              </div>
              <div className="space-y-1.5">
                {guideItems.map((item) => (
                  <div key={item.name} className="rounded-xl border border-[#244835] bg-[#0d1f16] p-2.5">
                    <p className="font-extrabold text-[#fde047]">{item.name}</p>
                    <p className="mt-0.5 text-[#cbd5e1]">{item.desc}</p>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={onToggleReducedMotion}
                  className="min-h-10 rounded-xl border border-[#2f5a44] bg-[#0e2218] px-3 text-xs font-bold text-[#e2e8f0]"
                >
                  Movimento Reduzido: {reducedMotion ? "Ativo" : "Desligado"}
                </button>
                <button
                  type="button"
                  onClick={onToggleFallback}
                  className="min-h-10 rounded-xl border border-[#2f5a44] bg-[#0e2218] px-3 text-xs font-bold text-[#e2e8f0]"
                >
                  Modo Acessível SVG: {fallbackActive ? "Ativo" : "Desligado"}
                </button>
              </div>
            </div>
          )}

          {activeTab === "history" && (
            <div className="space-y-2">
              {history.length === 0 ? (
                <p className="py-6 text-center text-xs text-[#94a3b8]">
                  Nenhuma rodada concluída nesta sessão ainda.
                </p>
              ) : (
                history.map((h) => (
                  <div
                    key={h.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-[#244835] bg-[#0e2218] px-3 py-2 text-xs"
                  >
                    <div>
                      <p className="font-bold text-[#f8fafc]">
                        {h.timestampLabel} {h.goldenForge ? `· ${highTag}` : ""}
                      </p>
                      <p className="text-[11px] text-[#94a3b8]">
                        Aposta {formatFcredMinor(h.stakeMinor)} · {h.winningLinesCount}{" "}
                        {h.winningLinesCount === 1 ? "linha" : "linhas"}
                      </p>
                    </div>
                    <div className="text-right font-mono">
                      <p className={`font-black ${h.won ? "text-[#4ade80]" : "text-[#94a3b8]"}`}>
                        {h.won ? `+${formatFcredMinor(h.payoutMinor)}` : "0,00"}
                      </p>
                      <p className="text-[11px] text-[#fde68a]">
                        {(h.multiplierX100 / 100).toFixed(2).replace(".", ",")}×
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
