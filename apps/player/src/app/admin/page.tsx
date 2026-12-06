"use client";

import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { ArrowLeft, Lock, RefreshCw, RotateCcw, ShieldAlert, ShieldCheck, Sliders } from "lucide-react";
import { useState } from "react";
import { PlayerShell } from "@/components/layout/PlayerShell";
import type { AdminRiskGameView, AdminRiskSnapshot } from "@/lib/server/admin-risk-store";
import { formatFcredMinor } from "@/lib/presentation/validate-event-book";

interface AdminRiskApiResponse extends AdminRiskSnapshot {
  defaultLocalPinHint: string | null;
}

interface GameDraft {
  enabled: boolean;
  minStakeFcred: string;
  maxStakeFcred: string;
  maxPayoutCapFcred: string;
  maxHouseLossFcred: string;
}

function minorToFcredInput(minor: number): string {
  return String(Math.round(minor / 100));
}

function fcredInputToMinor(raw: string): number {
  const num = Number(raw);
  if (!Number.isFinite(num) || num < 0) return 0;
  return Math.round(num * 100);
}

function GameRiskCard({
  game,
  unlocked,
  busy,
  onSave,
  onResetGame,
}: {
  game: AdminRiskGameView;
  unlocked: boolean;
  busy: boolean;
  onSave: (modelId: AdminRiskGameView["modelId"], draft: GameDraft) => Promise<void>;
  onResetGame: (modelId: AdminRiskGameView["modelId"]) => Promise<void>;
}) {
  const [draft, setDraft] = useState<GameDraft>(() => ({
    enabled: game.config.enabled,
    minStakeFcred: minorToFcredInput(game.config.minStakeMinor),
    maxStakeFcred: minorToFcredInput(game.config.maxStakeMinor),
    maxPayoutCapFcred: minorToFcredInput(game.config.maxPayoutCapMinor),
    maxHouseLossFcred: minorToFcredInput(game.config.maxHouseLossMinor),
  }));

  const houseProfit = game.stats.houseNetMinor >= 0;
  const rtpObsPct = game.stats.observedRtp !== null ? `${(game.stats.observedRtp * 100).toFixed(2)}%` : "—";
  const rtpTheoPct = `${(game.theoreticalRtp * 100).toFixed(2)}%`;

  const statusBadge = !game.config.enabled
    ? { label: "Pausado", cls: "border-rose-500/50 bg-rose-500/15 text-rose-300" }
    : game.stats.pausedByRiskLimit
      ? { label: "Exposição atingida", cls: "border-amber-500/60 bg-amber-500/15 text-amber-200" }
      : { label: "Ativo", cls: "border-[#16b364]/60 bg-[#12452b] text-[#86efac]" };

  return (
    <article
      data-testid={`admin-game-card-${game.modelId}`}
      className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4 shadow-[var(--elev-1)]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border)] pb-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="font-[var(--font-display)] text-base font-extrabold text-[var(--foreground)]">
              {game.title}
            </h2>
            <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${statusBadge.cls}`}>
              {statusBadge.label}
            </span>
          </div>
          <p className="text-xs text-[var(--muted-foreground)]">
            ID: <code>{game.modelId}</code> · RTP Teórico: <strong className="text-[var(--foreground)]">{rtpTheoPct}</strong> ·{" "}
            <Link href={`/simulation/${game.modelId}`} className="font-semibold text-[var(--primary)] hover:underline">
              Abrir jogo
            </Link>
          </p>
        </div>

        <button
          type="button"
          disabled={!unlocked || busy}
          onClick={() => onResetGame(game.modelId)}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--popover)] px-3 text-xs font-bold text-[var(--foreground)] hover:border-[var(--primary)] disabled:opacity-45"
        >
          <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
          <span>Zerar stats</span>
        </button>
      </div>

      {/* Telemetria em tempo real */}
      <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2.5">
          <span className="block text-[10px] font-bold uppercase text-[var(--muted-foreground)]">Rodadas (V/D)</span>
          <strong className="font-mono text-sm font-black tabular-nums text-[var(--foreground)]">
            {game.stats.rounds} ({game.stats.wins}/{game.stats.losses})
          </strong>
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2.5">
          <span className="block text-[10px] font-bold uppercase text-[var(--muted-foreground)]">Apostado / Pago</span>
          <strong className="font-mono text-xs font-extrabold tabular-nums text-[var(--foreground)]">
            {(game.stats.totalStakedMinor / 100).toFixed(0)} / {(game.stats.totalPayoutMinor / 100).toFixed(0)} F
          </strong>
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2.5">
          <span className="block text-[10px] font-bold uppercase text-[var(--muted-foreground)]">Saldo Casa (GGR)</span>
          <strong className={`font-mono text-sm font-black tabular-nums ${houseProfit ? "text-[#34d399]" : "text-rose-400"}`}>
            {houseProfit ? `+${formatFcredMinor(game.stats.houseNetMinor)}` : formatFcredMinor(game.stats.houseNetMinor)}
          </strong>
        </div>
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-2.5">
          <span className="block text-[10px] font-bold uppercase text-[var(--muted-foreground)]">RTP Observado</span>
          <strong className="font-mono text-sm font-black tabular-nums text-[var(--accent-gold)]">{rtpObsPct}</strong>
        </div>
      </div>

      {/* Controles operacionais de risco */}
      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <label className="flex min-h-11 items-center justify-between gap-2 rounded-xl border border-[var(--border)] bg-[var(--popover)] px-3 text-xs font-bold text-[var(--foreground)]">
          <span>Mesa ativa</span>
          <input
            type="checkbox"
            checked={draft.enabled}
            disabled={!unlocked || busy}
            onChange={(e) => setDraft((prev) => ({ ...prev, enabled: e.target.checked }))}
            className="h-5 w-5 accent-[var(--primary)]"
          />
        </label>

        <label className="block text-xs">
          <span className="mb-1 block font-bold text-[var(--muted-foreground)]">Aposta mín. (F)</span>
          <input
            type="number"
            min={1}
            disabled={!unlocked || busy}
            value={draft.minStakeFcred}
            onChange={(e) => setDraft((prev) => ({ ...prev, minStakeFcred: e.target.value }))}
            className="min-h-11 w-full rounded-xl border border-[var(--input)] bg-[var(--popover)] px-3 font-mono text-sm font-bold text-[var(--foreground)] disabled:opacity-45"
          />
        </label>

        <label className="block text-xs">
          <span className="mb-1 block font-bold text-[var(--muted-foreground)]">Aposta máx. (F)</span>
          <input
            type="number"
            min={1}
            disabled={!unlocked || busy}
            value={draft.maxStakeFcred}
            onChange={(e) => setDraft((prev) => ({ ...prev, maxStakeFcred: e.target.value }))}
            className="min-h-11 w-full rounded-xl border border-[var(--input)] bg-[var(--popover)] px-3 font-mono text-sm font-bold text-[var(--foreground)] disabled:opacity-45"
          />
        </label>

        <label className="block text-xs">
          <span className="mb-1 block font-bold text-[var(--muted-foreground)]">Teto prêmio/rodada (F)</span>
          <input
            type="number"
            min={0}
            disabled={!unlocked || busy}
            value={draft.maxPayoutCapFcred}
            onChange={(e) => setDraft((prev) => ({ ...prev, maxPayoutCapFcred: e.target.value }))}
            className="min-h-11 w-full rounded-xl border border-[var(--input)] bg-[var(--popover)] px-3 font-mono text-sm font-bold text-[var(--foreground)] disabled:opacity-45"
          />
        </label>

        <label className="block text-xs">
          <span className="mb-1 block font-bold text-[var(--muted-foreground)]">Limite perda casa (F)</span>
          <input
            type="number"
            min={0}
            disabled={!unlocked || busy}
            value={draft.maxHouseLossFcred}
            onChange={(e) => setDraft((prev) => ({ ...prev, maxHouseLossFcred: e.target.value }))}
            className="min-h-11 w-full rounded-xl border border-[var(--input)] bg-[var(--popover)] px-3 font-mono text-sm font-bold text-[var(--foreground)] disabled:opacity-45"
          />
        </label>
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] text-[var(--muted-foreground)]">
          0 = ilimitado / circuit breaker desativado. Ao atingir perda máxima da casa, novas apostas param automaticamente.
        </span>
        <button
          type="button"
          data-testid={`admin-save-${game.modelId}`}
          disabled={!unlocked || busy}
          onClick={() => void onSave(game.modelId, draft)}
          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl bg-[var(--primary)] px-4 text-xs font-black uppercase tracking-[0.04em] text-[var(--primary-foreground)] hover:bg-[var(--primary-hover)] disabled:opacity-45"
        >
          <Sliders aria-hidden="true" className="h-3.5 w-3.5" />
          <span>Salvar controles</span>
        </button>
      </div>
    </article>
  );
}

export default function AdminRiskPage() {
  const [pin, setPin] = useState<string>(() => {
    if (typeof window === "undefined") return "";
    return window.sessionStorage.getItem("cz_admin_pin") ?? "";
  });
  const [pinInput, setPinInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const {
    data: snapshot = null,
    refetch,
    isFetching,
  } = useQuery<AdminRiskApiResponse>({
    queryKey: ["admin-risk"],
    queryFn: async () => {
      const res = await fetch("/api/admin/risk", { cache: "no-store" });
      if (!res.ok) throw new Error("Falha ao consultar painel administrativo.");
      return (await res.json()) as AdminRiskApiResponse;
    },
  });

  const loadSnapshot = async () => {
    setErrorMsg(null);
    const res = await refetch();
    if (res.error) {
      setErrorMsg(res.error instanceof Error ? res.error.message : "Erro ao carregar telemetria.");
    }
  };

  const handleUnlock = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = pinInput.trim();
    if (!cleaned) return;
    setPin(cleaned);
    setPinInput("");
    setErrorMsg(null);
    setFeedback("PIN administrativo aplicado para esta sessão.");
    if (typeof window !== "undefined") {
      window.sessionStorage.setItem("cz_admin_pin", cleaned);
    }
  };

  const handleSaveGame = async (modelId: AdminRiskGameView["modelId"], draft: GameDraft) => {
    setBusy(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/admin/risk", {
        method: "PATCH",
        headers: {
          "Content-Type": "application/json",
          "x-admin-pin": pin,
        },
        body: JSON.stringify({
          modelId,
          enabled: draft.enabled,
          minStakeMinor: fcredInputToMinor(draft.minStakeFcred),
          maxStakeMinor: fcredInputToMinor(draft.maxStakeFcred),
          maxPayoutCapMinor: fcredInputToMinor(draft.maxPayoutCapFcred),
          maxHouseLossMinor: fcredInputToMinor(draft.maxHouseLossFcred),
        }),
      });
      const data = (await res.json()) as AdminRiskSnapshot & { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error ?? "Falha ao salvar configuração.");
        return;
      }
      await refetch();
      setFeedback(`Limites de ${modelId} atualizados com sucesso.`);
    } catch {
      setErrorMsg("Erro de rede ao atualizar limites.");
    } finally {
      setBusy(false);
    }
  };

  const handleResetStats = async (modelId?: AdminRiskGameView["modelId"]) => {
    setBusy(true);
    setFeedback(null);
    setErrorMsg(null);
    try {
      const res = await fetch("/api/admin/risk", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-admin-pin": pin,
        },
        body: JSON.stringify({ action: "reset_stats", modelId }),
      });
      const data = (await res.json()) as AdminRiskSnapshot & { error?: string };
      if (!res.ok) {
        setErrorMsg(data.error ?? "Falha ao zerar contadores.");
        return;
      }
      await refetch();
      setFeedback(modelId ? `Contadores de ${modelId} zerados.` : "Todos os contadores zerados.");
    } catch {
      setErrorMsg("Erro de rede ao zerar contadores.");
    } finally {
      setBusy(false);
    }
  };

  const unlocked = pin.length > 0;
  const ggr = snapshot?.totals.houseNetMinor ?? 0;

  return (
    <PlayerShell title="Administração · Risco e Telemetria">
      <div className="mx-auto max-w-[1120px] space-y-5 py-4 sm:py-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <Link
              href="/catalog"
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 text-xs font-bold text-[var(--foreground)] hover:border-[var(--primary)]"
            >
              <ArrowLeft aria-hidden="true" className="h-4 w-4" />
              <span>Catálogo</span>
            </Link>
            <div>
              <h1 className="font-[var(--font-display)] text-xl font-black text-[var(--foreground)] sm:text-2xl">
                Painel Administrativo · Gestão de Risco
              </h1>
              <p className="text-xs text-[var(--muted-foreground)]">
                Monitoramento de GGR, RTP observado vs teórico e limites operacionais por jogo (FCRED)
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={busy || isFetching}
              onClick={() => void loadSnapshot()}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 text-xs font-bold text-[var(--foreground)] hover:border-[var(--primary)]"
            >
              <RefreshCw aria-hidden="true" className="h-3.5 w-3.5 text-[var(--primary)]" />
              <span>Atualizar</span>
            </button>
            <button
              type="button"
              disabled={!unlocked || busy}
              onClick={() => void handleResetStats()}
              className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-[var(--border)] bg-[var(--card)] px-3 text-xs font-bold text-[var(--foreground)] hover:border-rose-500 disabled:opacity-45"
            >
              <RotateCcw aria-hidden="true" className="h-3.5 w-3.5" />
              <span>Zerar tudo</span>
            </button>
          </div>
        </div>

        {/* Nota transparente sobre integridade do RNG */}
        <div className="flex items-start gap-2.5 rounded-2xl border border-[#16b364]/45 bg-[#10261b] px-4 py-3 text-xs text-[#d1fae5]">
          <ShieldCheck aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0 text-[#34d399]" />
          <p>
            <strong>Integridade do sorteio preservada:</strong> os resultados usam CSPRNG imparcial conforme a tabela matemática declarada. O controle de risco da banca funciona de forma explícita por{" "}
            <strong>limites de aposta</strong>, <strong>teto de prêmio por rodada</strong>, <strong>pausa de mesa</strong> e{" "}
            <strong>circuit breaker por perda máxima acumulada</strong>.
          </p>
        </div>

        {/* Desbloqueio por PIN administrativo */}
        <form
          onSubmit={handleUnlock}
          className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4"
        >
          <div className="flex items-center gap-2">
            <Lock aria-hidden="true" className={`h-4 w-4 ${unlocked ? "text-[#34d399]" : "text-[var(--accent-gold)]"}`} />
            <div className="text-xs">
              <strong className="block text-[var(--foreground)]">
                {unlocked ? "Sessão administrativa desbloqueada" : "Desbloquear edição de limites"}
              </strong>
              {snapshot?.defaultLocalPinHint && (
                <span className="text-[var(--muted-foreground)]">
                  PIN local padrão: <code className="font-mono text-[var(--accent-gold)]">{snapshot.defaultLocalPinHint}</code>
                </span>
              )}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <input
              type="password"
              value={pinInput}
              onChange={(e) => setPinInput(e.target.value)}
              placeholder={unlocked ? "Alterar PIN..." : "Digite o PIN"}
              aria-label="PIN administrativo"
              className="min-h-11 rounded-xl border border-[var(--input)] bg-[var(--popover)] px-3 text-sm text-[var(--foreground)]"
            />
            <button
              type="submit"
              className="min-h-11 rounded-xl bg-[var(--primary)] px-4 text-xs font-black uppercase text-[var(--primary-foreground)]"
            >
              {unlocked ? "Atualizar PIN" : "Desbloquear"}
            </button>
          </div>
        </form>

        {feedback && (
          <div className="rounded-xl border border-[#16b364]/60 bg-[#123824] px-4 py-2.5 text-xs font-bold text-[#a7f3d0]">
            {feedback}
          </div>
        )}
        {errorMsg && (
          <div role="alert" className="flex items-center gap-2 rounded-xl border border-rose-500/60 bg-rose-500/15 px-4 py-2.5 text-xs font-bold text-rose-200">
            <ShieldAlert aria-hidden="true" className="h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {/* Consolidado global */}
        <section aria-label="Resumo financeiro FCRED" className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
            <span className="block text-[11px] font-bold uppercase text-[var(--muted-foreground)]">Rodadas Executadas</span>
            <strong className="mt-1 block font-mono text-2xl font-black tabular-nums text-[var(--foreground)]">
              {snapshot?.totals.rounds ?? 0}
            </strong>
          </div>
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
            <span className="block text-[11px] font-bold uppercase text-[var(--muted-foreground)]">Total Apostado</span>
            <strong className="mt-1 block font-mono text-2xl font-black tabular-nums text-[var(--foreground)]">
              {formatFcredMinor(snapshot?.totals.totalStakedMinor ?? 0)}
            </strong>
          </div>
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
            <span className="block text-[11px] font-bold uppercase text-[var(--muted-foreground)]">Total Pago aos Jogadores</span>
            <strong className="mt-1 block font-mono text-2xl font-black tabular-nums text-[var(--accent-gold)]">
              {formatFcredMinor(snapshot?.totals.totalPayoutMinor ?? 0)}
            </strong>
          </div>
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
            <span className="block text-[11px] font-bold uppercase text-[var(--muted-foreground)]">
              Resultado da Casa (GGR)
            </span>
            <strong className={`mt-1 block font-mono text-2xl font-black tabular-nums ${ggr >= 0 ? "text-[#34d399]" : "text-rose-400"}`}>
              {ggr >= 0 ? `+${formatFcredMinor(ggr)}` : formatFcredMinor(ggr)}
            </strong>
            <span className="text-[11px] text-[var(--muted-foreground)]">
              RTP Global: {snapshot?.totals.observedRtp !== null && snapshot?.totals.observedRtp !== undefined ? `${(snapshot.totals.observedRtp * 100).toFixed(2)}%` : "—"}
            </span>
          </div>
        </section>

        {/* Controles por jogo */}
        <section aria-label="Controles por jogo" className="space-y-4">
          {snapshot?.games.map((g) => (
            <GameRiskCard
              key={`${g.modelId}-${g.config.enabled}-${g.config.minStakeMinor}-${g.config.maxStakeMinor}-${g.config.maxPayoutCapMinor}-${g.config.maxHouseLossMinor}`}
              game={g}
              unlocked={unlocked}
              busy={busy}
              onSave={handleSaveGame}
              onResetGame={handleResetStats}
            />
          ))}
        </section>

        {/* Últimas rodadas auditadas */}
        <section aria-label="Últimas rodadas" className="rounded-2xl border border-[var(--border)] bg-[var(--card)] p-4">
          <h2 className="mb-3 font-[var(--font-display)] text-base font-extrabold text-[var(--foreground)]">
            Registro das Últimas Rodadas ({snapshot?.recentRounds.length ?? 0})
          </h2>
          {!snapshot || snapshot.recentRounds.length === 0 ? (
            <p className="text-xs text-[var(--muted-foreground)]">Nenhuma rodada registrada ainda.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-[var(--border)] text-[11px] uppercase text-[var(--muted-foreground)]">
                  <tr>
                    <th className="py-2 pr-3">Jogo</th>
                    <th className="py-2 pr-3">Modo</th>
                    <th className="py-2 pr-3">Aposta</th>
                    <th className="py-2 pr-3">Pagamento</th>
                    <th className="py-2 pr-3">Mult.</th>
                    <th className="py-2">Round ID</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border)] font-mono">
                  {snapshot.recentRounds.map((r) => (
                    <tr key={r.roundId}>
                      <td className="py-2 pr-3 font-sans font-bold text-[var(--foreground)]">{r.modelId}</td>
                      <td className="py-2 pr-3 text-[var(--muted-foreground)]">{r.mode}</td>
                      <td className="py-2 pr-3 tabular-nums">{formatFcredMinor(r.stakeMinor)}</td>
                      <td className={`py-2 pr-3 font-bold tabular-nums ${r.won ? "text-[#34d399]" : "text-[var(--muted-foreground)]"}`}>
                        {formatFcredMinor(r.payoutMinor)}
                      </td>
                      <td className="py-2 pr-3 tabular-nums text-[var(--accent-gold)]">{r.multiplierLabel}</td>
                      <td className="py-2 text-[11px] text-[var(--muted-foreground)]">{r.roundId}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </PlayerShell>
  );
}
