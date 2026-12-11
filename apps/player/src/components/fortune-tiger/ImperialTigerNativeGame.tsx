"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { playerFetch } from "@/lib/client/api";
import {
  TIGER_SYMBOL_FILE,
  TIGER_SYMBOL_LABEL,
  evaluateTigerWin,
  outcomeByGrid,
  randomTigerOutcome,
  type TigerWin,
} from "@/lib/fortune-tiger-math";
import type { FortuneTigerOutcome } from "@/lib/fortune-tiger-outcomes";

// Réplica nativa do Fortune Tiger: DOM + CSS puro (sem WebGL/Pixi), pra aba não
// travar o navegador da VM. Os assets são os do build H5 da PG Soft
// (public/126/...) já recortados em public/art/imperial-tiger/.
const SYMBOL_DIR = "/art/imperial-tiger/symbols";
const ART = "/art/imperial-tiger";
const AUDIO = "/126/assets/resources/native";
const BGM = `${AUDIO}/f6/f6949b0c-b6d6-461d-b817-e3f1b5a41a2b.20f4f.mp3`;
const SFX_WIN = `${AUDIO}/a0/a03e8a93-ea9d-4b03-8b7f-253dc6f68ce9.c8565.mp3`;
const SFX_BIG = `${AUDIO}/5a/5a0cd089-4bf5-4bad-9016-c678a9f85750.f7a43.mp3`;

const BETS = [1, 2, 5, 10] as const;
const GRID_CELLS = 9;
const SPIN_MS = 1400;

type Mascot = "idle" | "gesture" | "golden";

function symbolUrl(index: number): string {
  return `${SYMBOL_DIR}/${TIGER_SYMBOL_FILE[index] ?? "gold-ingot"}.webp`;
}

const TIGER_INDICES = [0, 2, 3, 4, 5, 6, 7] as const;

function randomColumn(): number[] {
  return Array.from(
    { length: 3 },
    () => TIGER_INDICES[Math.floor(Math.random() * TIGER_INDICES.length)],
  );
}

export function ImperialTigerNativeGame() {
  const [grid, setGrid] = useState<number[]>(() => [6, 7, 6, 7, 6, 7, 6, 7, 6]);
  const [spinning, setSpinning] = useState(false);
  const [balance, setBalance] = useState<number | null>(null);
  const [bet, setBet] = useState<number>(1);
  const [win, setWin] = useState<TigerWin | null>(null);
  const [freeSpins, setFreeSpins] = useState(0);
  const [mascot, setMascot] = useState<Mascot>("idle");
  const [bigWin, setBigWin] = useState(false);
  const [muted, setMuted] = useState(false);
  const [message, setMessage] = useState("Toque em Girar para começar.");

  const atkRef = useRef<string | null>(null);
  const originRef = useRef<string>("");
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const bgmRef = useRef<HTMLAudioElement | null>(null);
  const sfxRef = useRef<HTMLAudioElement | null>(null);

  const petals = useMemo(
    () =>
      Array.from({ length: 10 }, (_, i) => ({
        left: (i * 97) % 100,
        delay: (i * 1.37) % 9,
        duration: 7 + ((i * 2.11) % 6),
        size: 10 + ((i * 7) % 14),
      })),
    [],
  );

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const launched = (await playerFetch("/api/pg/launch", {
          method: "POST",
          body: JSON.stringify({ gameCode: "fortune-tiger" }),
        })) as { launchUrl?: string; userBalance?: number };
        if (!alive || !launched.launchUrl) return;
        const origin = new URL(launched.launchUrl).origin;
        originRef.current = origin;
        const tk = new URL(launched.launchUrl).searchParams.get("t") ?? "";
        const session = (await fetch(
          `${origin}/web-api/auth/session/v2/verifySession`,
          { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tk, gi: "126" }) },
        ).then((r) => r.json())) as { dt?: { tk?: string } };
        if (!alive) return;
        atkRef.current = session?.dt?.tk ?? null;
        setBalance(typeof launched.userBalance === "number" ? launched.userBalance : 1000);
      } catch {
        if (alive) setBalance(1000);
      }
    })();
    return () => {
      alive = false;
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  const play = useCallback(
    (src: string, loop = false) => {
      if (muted) return;
      const el = loop ? (bgmRef.current ??= new Audio(src)) : (sfxRef.current ??= new Audio(src));
      el.loop = loop;
      el.currentTime = 0;
      void el.play().catch(() => undefined);
    },
    [muted],
  );

  const spinRef = useRef<() => void>(() => undefined);

  const spin = useCallback(() => {
    if (spinning) return;
    setSpinning(true);
    setWin(null);
    setBigWin(false);
    setMascot("idle");
    play(BGM, true);
    const free = freeSpins > 0;
    if (!free) setBalance((b) => (b === null ? b : b - bet));
    setMessage(free ? "Free spin automático…" : "Girando…");

    timerRef.current = setInterval(() => {
      setGrid((g) => g.map((_, i) => randomColumn()[i % 3]));
    }, 90);

    const settle = async () => {
      if (timerRef.current) clearInterval(timerRef.current);
      let outcome: FortuneTigerOutcome;
      if (atkRef.current && originRef.current) {
        try {
          const data = (await fetch(`${originRef.current}/game-api/fortune-tiger/v2/Spin`, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ atk: atkRef.current, cs: free ? 0 : bet, ml: 1 }),
          }).then((r) => r.json())) as { dt?: { si?: { rl?: number[]; bl?: number } } };
          const rl = data?.dt?.si?.rl;
          outcome = (rl && outcomeByGrid(rl)) || randomTigerOutcome();
          if (typeof data?.dt?.si?.bl === "number") setBalance(data.dt.si.bl);
        } catch {
          outcome = randomTigerOutcome();
        }
      } else {
        outcome = randomTigerOutcome();
      }
      const result = evaluateTigerWin(outcome, bet);
      setGrid(outcome.orl);
      setSpinning(false);
      setWin(result.amount > 0 ? result : null);
      if (result.freeSpins > 0) setFreeSpins((f) => f + result.freeSpins);
      if (result.amount >= bet * 10) {
        setBigWin(true);
        setMascot("golden");
        play(SFX_BIG);
      } else if (result.amount > 0) {
        setMascot("gesture");
        play(SFX_WIN);
      }
      setMessage(
        result.amount > 0
          ? `Ganhou ${result.amount.toFixed(2)}! ${result.freeSpins ? `+${result.freeSpins} free spins.` : ""}`
          : "Sem prêmio dessa vez.",
      );
      const leftover = result.freeSpins;
      if (leftover > 0) {
        setTimeout(() => {
          setFreeSpins((f) => Math.max(0, f - 1));
          spinRef.current?.();
        }, 1100);
      }
    };
    setTimeout(settle, SPIN_MS);
  }, [spinning, bet, freeSpins, play]);

  spinRef.current = spin;

  const winCells = useMemo(() => {
    const set = new Set<number>();
    win?.lines.forEach((l) => l.positions.forEach((p) => set.add(p)));
    return set;
  }, [win]);

  return (
    <main className="relative min-h-dvh overflow-hidden bg-[#12060a] text-[#f6e7c9]">
      <style>{`
        @keyframes tg-petal { from { transform: translate3d(0,-12vh,0) rotate(0deg); } to { transform: translate3d(-6vw,112vh,0) rotate(540deg); } }
        @keyframes tg-drop { 0% { transform: translate3d(0,-26%,0); opacity:.4; } 70% { transform: translate3d(0,6%,0); opacity:1; } 100% { transform: none; } }
        @keyframes tg-glow { 0%,100% { box-shadow: 0 0 0 0 rgba(255,205,92,.0); } 50% { box-shadow: 0 0 22px 4px rgba(255,205,92,.75); } }
        .tg-petal { position:absolute; top:0; border-radius: 60% 0 60% 0; background: radial-gradient(circle at 30% 30%, #ffd7e6, #f78fb8); opacity:.85; animation: tg-petal linear infinite; will-change: transform; }
        .tg-cell-drop { animation: tg-drop .45s cubic-bezier(.2,.9,.3,1.2); }
        .tg-win { animation: tg-glow 1s ease-in-out infinite; }
      `}</style>

      {petals.map((p, i) => (
        <span
          key={i}
          aria-hidden="true"
          className="tg-petal"
          style={{
            left: `${p.left}%`,
            width: p.size,
            height: p.size,
            animationDelay: `${p.delay}s`,
            animationDuration: `${p.duration}s`,
          }}
        />
      ))}

      <div
        className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-70"
        style={{ backgroundImage: `url(${ART}/backdrop.webp)` }}
        aria-hidden="true"
      />

      <div className="relative mx-auto flex min-h-dvh w-full max-w-md flex-col items-center gap-3 px-4 py-5">
        <header className="w-full text-center">
          <h1 className="text-xl font-extrabold tracking-wide text-[#ffd76a]">Fortune Tiger</h1>
          <p className="text-[11px] uppercase tracking-[0.2em] text-[#e8b98a]">Tigre Imperial · 3×3</p>
        </header>

        <img
          src={`${ART}/${mascot === "golden" ? "golden" : mascot === "gesture" ? "gesture" : "idle"}.webp`}
          alt={mascot === "idle" ? "Tigre aguardando" : "Tigre reagindo ao prêmio"}
          className="h-24 w-24 object-contain transition-transform duration-500"
          style={{ transform: mascot === "idle" ? "none" : "scale(1.12)" }}
        />

        <div
          className="relative w-full rounded-2xl p-3"
          style={{ backgroundImage: `url(${ART}/backdrop-gold.webp)`, backgroundSize: "100% 100%" }}
        >
          <div className="grid grid-cols-3 gap-1.5">
            {grid.map((symbol, i) => (
              <div
                key={i}
                className={`flex aspect-square items-center justify-center rounded-lg bg-[#3a0d16]/70 ${
                  winCells.has(i) ? "tg-win" : ""
                } ${spinning ? "" : "tg-cell-drop"}`}
              >
                <img
                  src={symbolUrl(symbol)}
                  alt={TIGER_SYMBOL_LABEL[symbol] ?? "símbolo"}
                  className="h-full w-full object-contain p-1"
                  draggable={false}
                />
              </div>
            ))}
          </div>
          {win ? (
            <div
              className={`absolute inset-x-6 top-1/2 -translate-y-1/2 rounded-xl px-3 py-2 text-center font-extrabold shadow-lg ${
                bigWin ? "bg-[#ffd76a] text-[#3a0d16] text-lg" : "bg-[#3a0d16]/90 text-[#ffd76a]"
              }`}
              role="status"
            >
              {bigWin ? "BIG WIN " : "GANHOU "} {win.amount.toFixed(2)}
            </div>
          ) : null}
        </div>

        <p aria-live="polite" className="min-h-5 text-center text-xs text-[#f0d9b0]">
          {message}
          {freeSpins > 0 ? ` · ${freeSpins} free spin(s)` : ""}
        </p>

        <div className="flex w-full items-center justify-center gap-2">
          {BETS.map((b) => (
            <button
              key={b}
              type="button"
              onClick={() => setBet(b)}
              disabled={spinning}
              className={`min-h-9 rounded-full px-3 text-xs font-bold ${
                bet === b ? "bg-[#ffd76a] text-[#3a0d16]" : "bg-[#3a0d16]/80 text-[#f0d9b0]"
              }`}
            >
              {b}
            </button>
          ))}
          <button
            type="button"
            onClick={() => setMuted((m) => !m)}
            className="min-h-9 rounded-full bg-[#3a0d16]/80 px-3 text-xs font-bold text-[#f0d9b0]"
          >
            {muted ? "Som off" : "Som on"}
          </button>
        </div>

        <button
          type="button"
          onClick={spin}
          disabled={spinning}
          className="min-h-12 w-full rounded-full bg-gradient-to-b from-[#ffd76a] to-[#e0a83c] text-base font-extrabold text-[#3a0d16] disabled:opacity-60"
        >
          {spinning ? "Girando…" : freeSpins > 0 ? "Free spin" : `Girar (${bet})`}
        </button>

        <dl className="grid w-full grid-cols-2 gap-2 text-center text-xs">
          <div className="rounded-lg bg-[#3a0d16]/70 px-2 py-1.5">
            <dt className="text-[#e8b98a]">Saldo</dt>
            <dd className="font-bold text-[#ffd76a]">{balance === null ? "…" : balance.toFixed(2)}</dd>
          </div>
          <div className="rounded-lg bg-[#3a0d16]/70 px-2 py-1.5">
            <dt className="text-[#e8b98a]">Símbolos</dt>
            <dd className="text-[#f0d9b0]">{Object.values(TIGER_SYMBOL_LABEL).join(" · ")}</dd>
          </div>
        </dl>
      </div>
    </main>
  );
}