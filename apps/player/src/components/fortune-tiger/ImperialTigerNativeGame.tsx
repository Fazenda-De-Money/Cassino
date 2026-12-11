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

// Fortune Tiger da PG Soft recriado do zero: palco retrato como o jogo original,
// DOM/CSS puro (sem WebGL) pra roda em navegador sem GPU. Assets, trilha e a
// matemática dos 483 desfechos são os do build H5 da PG Soft.
const ART = "/art/imperial-tiger";
const SYMBOL_DIR = `${ART}/symbols`;
const BGM = "/audio/fortune-tiger/bgm.mp3";
const SFX_WIN = "/audio/fortune-tiger/win.mp3";
const SFX_BIG = "/audio/fortune-tiger/bigwin.mp3";

const BETS = [0.2, 0.5, 1, 2, 5, 10] as const;
const CYCLE_MS = 80;
const STAGGER_MS = 260;

type Mascot = "idle" | "cheer" | "gold";

function symbolUrl(index: number): string {
  return `${SYMBOL_DIR}/${TIGER_SYMBOL_FILE[index] ?? "gold-ingot"}.webp`;
}

const CYCLE_POOL = [0, 2, 3, 4, 5, 6, 7];
const cycleSymbol = (): number => CYCLE_POOL[Math.floor(Math.random() * CYCLE_POOL.length)];

export function ImperialTigerNativeGame() {
  const [grid, setGrid] = useState<number[]>([6, 7, 6, 7, 6, 7, 6, 7, 6]);
  const [spinning, setSpinning] = useState(false);
  const [abertas, setAbertas] = useState(3);
  const [balance, setBalance] = useState<number | null>(null);
  const [bet, setBet] = useState<number>(1);
  const [win, setWin] = useState<TigerWin | null>(null);
  const [freeSpins, setFreeSpins] = useState(0);
  const [turbo, setTurbo] = useState(false);
  const [auto, setAuto] = useState(false);
  const [mascot, setMascot] = useState<Mascot>("idle");
  const [bigWin, setBigWin] = useState(false);
  const [muted, setMuted] = useState(false);
  const [message, setMessage] = useState("Aposte e gire — o tigre acompanha.");

  const atkRef = useRef<string | null>(null);
  const originRef = useRef("");
  const cycleRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const bgmRef = useRef<HTMLAudioElement | null>(null);
  const sfxRef = useRef<HTMLAudioElement | null>(null);
  const autoRef = useRef(false);
  autoRef.current = auto;

  const petals = useMemo(
    () =>
      Array.from({ length: 12 }, (_, i) => ({
        left: (i * 83) % 100,
        delay: (i * 1.13) % 8,
        duration: 6 + ((i * 1.7) % 5),
        size: 8 + ((i * 5) % 12),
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
        const url = new URL(launched.launchUrl);
        originRef.current = url.origin;
        const session = (await fetch(
          `${url.origin}/web-api/auth/session/v2/verifySession`,
          { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ tk: url.searchParams.get("t") ?? "", gi: "126" }) },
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
      if (cycleRef.current) clearInterval(cycleRef.current);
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

  const spin = useCallback(
    (isFree: boolean) => {
      if (spinning) return;
      setSpinning(true);
      setWin(null);
      setBigWin(false);
      setMascot("idle");
      setAbertas(0);
      play(BGM, true);
      if (!isFree) setBalance((b) => (b === null ? b : b - bet));
      setMessage(isFree ? "Free spin do tigre…" : "Girando…");

      if (cycleRef.current) clearInterval(cycleRef.current);
      cycleRef.current = setInterval(() => setGrid(Array.from({ length: 9 }, cycleSymbol)), CYCLE_MS);

      const settle = async () => {
        if (cycleRef.current) clearInterval(cycleRef.current);
        let outcome: FortuneTigerOutcome;
        if (atkRef.current && originRef.current) {
          try {
            const data = (await fetch(`${originRef.current}/game-api/fortune-tiger/v2/Spin`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ atk: atkRef.current, cs: isFree ? 0 : bet, ml: 1 }),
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
        const columns = [0, 1, 2].map((c) => outcome.orl.slice(c * 3, c * 3 + 3));
        for (let c = 0; c < 3; c += 1) {
          await new Promise((r) => setTimeout(r, turbo ? 60 : STAGGER_MS));
          setAbertas(c + 1);
          setGrid((g) => {
            const next = [...g];
            columns[c].forEach((symbol, row) => {
              next[row * 3 + c] = symbol;
            });
            return next;
          });
        }
        setSpinning(false);
        setWin(result.amount > 0 ? result : null);
        if (result.freeSpins > 0) setFreeSpins((f) => f + result.freeSpins);
        if (result.amount >= bet * 10) {
          setBigWin(true);
          setMascot("gold");
          play(SFX_BIG);
        } else if (result.amount > 0) {
          setMascot("cheer");
          play(SFX_WIN);
        }
        setMessage(
          result.amount > 0
            ? `Ganhou ${result.amount.toFixed(2)}${result.freeSpins ? ` · +${result.freeSpins} free spin` : ""}.`
            : "Sem prêmio. O tigre avisa na próxima.",
        );
        const pending = result.freeSpins;
        if (pending > 0) {
          setTimeout(() => {
            setFreeSpins((f) => Math.max(0, f - 1));
            spinRef.current(true);
          }, turbo ? 350 : 900);
        } else if (autoRef.current) {
          setTimeout(() => spinRef.current(false), turbo ? 350 : 900);
        }
      };
      setTimeout(settle, turbo ? 350 : 900);
    },
    [spinning, bet, turbo, play],
  );

  const spinRef = useRef<(isFree: boolean) => void>(() => undefined);
  spinRef.current = spin;

  const winCells = useMemo(() => {
    const set = new Set<number>();
    win?.lines.forEach((l) => l.positions.forEach((p) => set.add(p)));
    return set;
  }, [win]);

  const betStep = (dir: 1 | -1) => {
    const i = BETS.indexOf(bet as (typeof BETS)[number]);
    const next = BETS[Math.min(BETS.length - 1, Math.max(0, (i < 0 ? 2 : i) + dir))];
    setBet(next);
  };

  return (
    <main className="flex min-h-dvh items-center justify-center bg-[#0c0407] p-2">
      <style>{`
        @keyframes tg-petal { from { transform: translate3d(0,-14%,0) rotate(0deg); } to { transform: translate3d(-8vw,114%,0) rotate(560deg); } }
        @keyframes tg-drop { 0% { transform: translate3d(0,-30%,0); opacity:.35; } 70% { transform: translate3d(0,7%,0); opacity:1; } 100% { transform: none; } }
        @keyframes tg-glow { 0%,100% { box-shadow: 0 0 0 0 rgba(255,205,92,0); } 50% { box-shadow: 0 0 20px 5px rgba(255,205,92,.8); } }
        .tg-petal { position:absolute; top:0; border-radius: 60% 0 60% 0; background: radial-gradient(circle at 30% 30%, #ffd7e6, #f78fb8); opacity:.85; animation: tg-petal linear infinite; will-change: transform; pointer-events:none; }
        .tg-drop { animation: tg-drop .4s cubic-bezier(.2,.9,.3,1.2); }
        .tg-glow { animation: tg-glow 1s ease-in-out infinite; }
      `}</style>

      <div
        className="relative flex h-[min(94vh,820px)] w-full max-w-[430px] flex-col overflow-hidden rounded-2xl border border-[#5a2a1c] shadow-2xl"
        style={{ backgroundImage: `url(${ART}/backdrop.webp)`, backgroundSize: "cover", backgroundPosition: "center" }}
      >
        {petals.map((p, i) => (
          <span key={i} aria-hidden="true" className="tg-petal" style={{ left: `${p.left}%`, width: p.size, height: p.size, animationDelay: `${p.delay}s`, animationDuration: `${p.duration}s` }} />
        ))}

        <header className="relative z-10 flex items-center justify-between gap-2 px-3 pt-3">
          <dl className="rounded-lg bg-black/55 px-2.5 py-1 text-center">
            <dt className="text-[9px] uppercase tracking-widest text-[#e8b98a]">Saldo</dt>
            <dd className="text-sm font-bold text-[#ffd76a]">{balance === null ? "…" : balance.toFixed(2)}</dd>
          </dl>
          <h1 className="text-center text-sm font-extrabold tracking-wide text-[#ffd76a] drop-shadow">
            FORTUNE TIGER
            <span className="block text-[9px] font-medium tracking-[0.25em] text-[#e8b98a]">PG SOFT · 3×3</span>
          </h1>
          <dl className="rounded-lg bg-black/55 px-2.5 py-1 text-center">
            <dt className="text-[9px] uppercase tracking-widest text-[#e8b98a]">Prêmio</dt>
            <dd className="text-sm font-bold text-[#ffd76a]">{win ? win.amount.toFixed(2) : "0.00"}</dd>
          </dl>
        </header>

        <img
          src={`${ART}/${mascot === "gold" ? "golden" : mascot === "cheer" ? "gesture" : "idle"}.webp`}
          alt={mascot === "idle" ? "Tigre aguardando" : "Tigre reagindo ao giro"}
          className="relative z-10 mx-auto mt-1 h-16 w-16 object-contain"
          style={{ transform: mascot === "idle" ? "none" : "scale(1.15)", transition: "transform .4s" }}
        />

        <div
          className="relative z-10 mx-3 mt-1 flex-1 rounded-xl p-2"
          style={{ backgroundImage: `url(${ART}/backdrop-gold.webp)`, backgroundSize: "100% 100%" }}
        >
          <div className="grid h-full grid-cols-3 grid-rows-3 gap-1.5">
            {grid.map((symbol, i) => {
              const column = i % 3;
              const shown = column < abertas || !spinning;
              return (
                <div
                  key={i}
                  className={`flex items-center justify-center rounded-lg bg-[#2a0a10]/80 ${winCells.has(i) && !spinning ? "tg-glow" : ""} ${shown && !spinning ? "tg-drop" : ""}`}
                >
                  <img src={symbolUrl(shown ? symbol : cycleSymbol())} alt={TIGER_SYMBOL_LABEL[symbol] ?? "símbolo"} className="h-full w-full object-contain p-1" draggable={false} />
                </div>
              );
            })}
          </div>
          {win && !spinning ? (
            <div
              className={`absolute inset-x-8 top-1/2 -translate-y-1/2 rounded-xl px-3 py-2 text-center font-extrabold ${bigWin ? "bg-[#ffd76a] text-[#3a0d16]" : "bg-[#2a0a10]/92 text-[#ffd76a]"}`}
              role="status"
            >
              {bigWin ? "BIG WIN" : "GANHOU"} {win.amount.toFixed(2)}
            </div>
          ) : null}
        </div>

        <p aria-live="polite" className="relative z-10 min-h-4 px-3 pt-1 text-center text-[10px] text-[#f0d9b0]">
          {message}
          {freeSpins > 0 ? ` · ${freeSpins} free spin(s)` : ""}
        </p>

        <footer className="relative z-10 flex items-end justify-between gap-2 px-3 pb-3 pt-1">
          <div className="flex flex-col gap-1">
            <div className="flex items-center gap-1">
              <button type="button" onClick={() => betStep(-1)} disabled={spinning} aria-label="Diminuir aposta" className="h-7 w-7 rounded-full bg-black/60 text-sm font-bold text-[#f0d9b0]">−</button>
              <span className="min-w-12 rounded bg-black/55 px-1 text-center text-xs font-bold text-[#ffd76a]">{bet.toFixed(2)}</span>
              <button type="button" onClick={() => betStep(1)} disabled={spinning} aria-label="Aumentar aposta" className="h-7 w-7 rounded-full bg-black/60 text-sm font-bold text-[#f0d9b0]">+</button>
            </div>
            <div className="flex gap-1">
              <button type="button" onClick={() => setTurbo((t) => !t)} aria-pressed={turbo} className={`rounded px-2 py-0.5 text-[9px] font-bold ${turbo ? "bg-[#ffd76a] text-[#3a0d16]" : "bg-black/55 text-[#e8b98a]"}`}>TURBO</button>
              <button type="button" onClick={() => setAuto((a) => !a)} aria-pressed={auto} className={`rounded px-2 py-0.5 text-[9px] font-bold ${auto ? "bg-[#ffd76a] text-[#3a0d16]" : "bg-black/55 text-[#e8b98a]"}`}>AUTO</button>
              <button type="button" onClick={() => setMuted((m) => !m)} className="rounded bg-black/55 px-2 py-0.5 text-[9px] font-bold text-[#e8b98a]">{muted ? "SOM OFF" : "SOM ON"}</button>
            </div>
          </div>

          <button
            type="button"
            onClick={() => spin(freeSpins > 0)}
            disabled={spinning}
            aria-label={freeSpins > 0 ? "Free spin" : "Girar"}
            className="flex h-16 w-16 items-center justify-center rounded-full border-4 border-[#8a5a1c] bg-gradient-to-b from-[#ffd76a] to-[#d99a2b] text-[10px] font-extrabold text-[#3a0d16] shadow-lg disabled:opacity-60"
          >
            {spinning ? "…" : freeSpins > 0 ? "FREE" : "GIRAR"}
          </button>
        </footer>
      </div>
    </main>
  );
}