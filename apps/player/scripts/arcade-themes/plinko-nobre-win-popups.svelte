<script lang="ts">
  import { winRecords } from '$lib/stores/game';
  import { isAnimationOn } from '$lib/stores/settings';
  import type { WinRecord } from '$lib/types';

  interface Props {
    onScreenShake?: () => void;
    onBigWinCollect?: () => void;
  }

  let { onScreenShake, onBigWinCollect }: Props = $props();

  type LowToast = {
    id: string;
    multiplier: number;
    value: number;
    leftPct: number;
    stackOffset: number;
  };

  type MediumBanner = {
    id: string;
    multiplier: number;
    targetValue: number;
    displayValue: number;
  };

  type BigModal = {
    id: string;
    multiplier: number;
    targetValue: number;
    displayValue: number;
    countingDone: boolean;
  };

  let lowToasts = $state<LowToast[]>([]);
  let mediumBanner = $state<MediumBanner | null>(null);
  let bigModal = $state<BigModal | null>(null);
  let lastProcessedId = $state<string | null>(null);
  let coinCanvas = $state<HTMLCanvasElement | null>(null);

  let mediumRaf: number | null = null;
  let mediumCloseTimer: ReturnType<typeof setTimeout> | null = null;
  let bigRaf: number | null = null;
  let bigAutoCloseTimer: ReturnType<typeof setTimeout> | null = null;
  let coinRaf: number | null = null;

  // WebAudio sintetizado (zero dependência externa, 100% offline/CSP-safe)
  let audioCtx: AudioContext | null = null;
  function getAudio(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    try {
      if (!audioCtx) {
        const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (Ctx) audioCtx = new Ctx();
      }
      if (audioCtx && audioCtx.state === 'suspended') {
        audioCtx.resume().catch(() => {});
      }
      return audioCtx;
    } catch {
      return null;
    }
  }

  function playSoftChime() {
    const ctx = getAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(1180, now);
    osc.frequency.exponentialRampToValueAtTime(1760, now + 0.09);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.17);
  }

  function playMediumWin() {
    const ctx = getAudio();
    if (!ctx) return;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const now = ctx.currentTime + i * 0.07;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.09, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.25);
    });
  }

  function playBigWinCelebration() {
    const ctx = getAudio();
    if (!ctx) return;
    const chord = [261.63, 329.63, 392.0, 523.25, 659.25, 783.99];
    chord.forEach((freq, i) => {
      const now = ctx.currentTime + i * 0.055;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i < 3 ? 'sawtooth' : 'triangle';
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.65);
      osc.connect(gain).connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.68);
    });
  }

  function playTick() {
    const ctx = getAudio();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(920, now);
    gain.gain.setValueAtTime(0.03, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.035);
    osc.connect(gain).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.04);
  }

  function fmt(v: number): string {
    return v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function fmtMult(m: number): string {
    return Number.isInteger(m) ? `${m}×` : `${m.toString().replace('.', ',')}×`;
  }

  function triggerWin(record: Pick<WinRecord, 'id' | 'binIndex' | 'rowCount' | 'payout'>) {
    const mult = record.payout.multiplier;
    const val = record.payout.value;
    if (val <= 0) return;

    // Nível 3: GANHO ALTO (> 5x)
    if (mult > 5) {
      openBigModal(record.id, mult, val);
      return;
    }

    // Nível 2: GANHO MÉDIO (2.5x a 5x)
    if (mult >= 2.5) {
      openMediumBanner(record.id, mult, val);
      return;
    }

    // Nível 1: GANHO BAIXO (< 2.5x) — nunca sobrepõe Banner Médio ou Modal Grande
    if (mediumBanner || bigModal) {
      playSoftChime();
      return;
    }
    const totalBins = Math.max(2, record.rowCount + 1);
    const rawPct = ((record.binIndex + 0.5) / totalBins) * 100;
    const leftPct = Math.max(18, Math.min(82, rawPct));
    const stackOffset = (lowToasts.length % 3) * 32;
    const toast: LowToast = {
      id: record.id,
      multiplier: mult,
      value: val,
      leftPct,
      stackOffset,
    };
    lowToasts = [...lowToasts.slice(-2), toast];
    playSoftChime();

    setTimeout(() => {
      lowToasts = lowToasts.filter((t) => t.id !== toast.id);
    }, 1150);
  }

  function openMediumBanner(id: string, multiplier: number, targetValue: number) {
    if (mediumRaf !== null) cancelAnimationFrame(mediumRaf);
    if (mediumCloseTimer !== null) clearTimeout(mediumCloseTimer);

    lowToasts = [];
    const startVal = targetValue * 0.25;
    mediumBanner = { id, multiplier, targetValue, displayValue: startVal };
    playMediumWin();

    const start = performance.now();
    const duration = 250;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      if (mediumBanner && mediumBanner.id === id) {
        mediumBanner = { ...mediumBanner, displayValue: startVal + (targetValue - startVal) * eased };
      }
      if (t < 1) {
        mediumRaf = requestAnimationFrame(step);
      } else {
        if (mediumBanner && mediumBanner.id === id) {
          mediumBanner = { ...mediumBanner, displayValue: targetValue };
        }
        mediumRaf = null;
      }
    };
    mediumRaf = requestAnimationFrame(step);

    mediumCloseTimer = setTimeout(() => {
      if (mediumBanner?.id === id) mediumBanner = null;
    }, 1600);
  }

  function closeMediumBanner() {
    if (mediumRaf !== null) cancelAnimationFrame(mediumRaf);
    if (mediumCloseTimer !== null) clearTimeout(mediumCloseTimer);
    mediumBanner = null;
  }

  function openBigModal(id: string, multiplier: number, targetValue: number) {
    if (bigRaf !== null) cancelAnimationFrame(bigRaf);
    if (bigAutoCloseTimer !== null) clearTimeout(bigAutoCloseTimer);

    lowToasts = [];
    mediumBanner = null;
    if (multiplier >= 10) onScreenShake?.();
    playBigWinCelebration();
    bigModal = {
      id,
      multiplier,
      targetValue,
      displayValue: targetValue * 0.08,
      countingDone: false,
    };

    const start = performance.now();
    const duration = 2200;
    let lastTickAt = start;
    const step = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 2.6);
      if (now - lastTickAt > 95 && t < 1) {
        lastTickAt = now;
        playTick();
      }
      if (bigModal && bigModal.id === id) {
        bigModal = {
          ...bigModal,
          displayValue: targetValue * eased,
          countingDone: t >= 1,
        };
      }
      if (t < 1) {
        bigRaf = requestAnimationFrame(step);
      } else {
        bigRaf = null;
        bigAutoCloseTimer = setTimeout(() => {
          collectBigModal();
        }, 3500);
      }
    };
    bigRaf = requestAnimationFrame(step);
  }

  function handleBigModalClick() {
    if (!bigModal) return;
    if (!bigModal.countingDone) {
      if (bigRaf !== null) cancelAnimationFrame(bigRaf);
      bigRaf = null;
      bigModal = {
        ...bigModal,
        displayValue: bigModal.targetValue,
        countingDone: true,
      };
      if (bigAutoCloseTimer !== null) clearTimeout(bigAutoCloseTimer);
      bigAutoCloseTimer = setTimeout(() => collectBigModal(), 3500);
      return;
    }
    collectBigModal();
  }

  function collectBigModal() {
    if (bigRaf !== null) cancelAnimationFrame(bigRaf);
    if (bigAutoCloseTimer !== null) clearTimeout(bigAutoCloseTimer);
    if (coinRaf !== null) cancelAnimationFrame(coinRaf);
    bigModal = null;
    onBigWinCollect?.();
  }

  // Cascata de Moedas 3D em arco parabólico no Canvas quando Big Modal está aberto
  $effect(() => {
    const canvas = coinCanvas;
    if (!bigModal || !canvas || !$isAnimationOn) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const resize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
    };
    resize();

    type Coin = {
      x: number;
      y: number;
      vx: number;
      vy: number;
      r: number;
      rot: number;
      vrot: number;
      spin: number;
      isSpark: boolean;
    };

    const coins: Coin[] = [];
    const spawnBatch = (n: number) => {
      const cx = canvas.width / 2;
      const cy = canvas.height * 0.56;
      for (let i = 0; i < n; i += 1) {
        const isSpark = Math.random() < 0.35;
        const angle = -Math.PI * 0.15 - Math.random() * Math.PI * 0.7;
        const speed = 5 + Math.random() * 8.5;
        coins.push({
          x: cx + (Math.random() - 0.5) * 80,
          y: cy + (Math.random() - 0.5) * 40,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 2.5,
          r: isSpark ? 2.2 + Math.random() * 2 : 9 + Math.random() * 6,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 0.18,
          spin: Math.random() * Math.PI * 2,
          isSpark,
        });
      }
    };
    spawnBatch(28);

    let frame = 0;
    const loop = () => {
      frame += 1;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      if (frame % 10 === 0 && coins.length < 90) spawnBatch(4);

      for (let i = coins.length - 1; i >= 0; i -= 1) {
        const c = coins[i];
        c.x += c.vx;
        c.y += c.vy;
        c.vy += 0.28;
        c.rot += c.vrot;
        c.spin += 0.16;

        if (c.y > canvas.height + 40) {
          coins.splice(i, 1);
          continue;
        }

        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(c.rot);
        if (c.isSpark) {
          ctx.fillStyle = '#FDE68A';
          ctx.shadowColor = '#F5C869';
          ctx.shadowBlur = 8;
          ctx.beginPath();
          ctx.arc(0, 0, c.r, 0, Math.PI * 2);
          ctx.fill();
        } else {
          const scaleX = Math.max(0.22, Math.abs(Math.cos(c.spin)));
          ctx.scale(scaleX, 1);
          const g = ctx.createRadialGradient(-c.r * 0.3, -c.r * 0.3, 1, 0, 0, c.r);
          g.addColorStop(0, '#FFFBEB');
          g.addColorStop(0.45, '#F5C869');
          g.addColorStop(1, '#92400E');
          ctx.fillStyle = g;
          ctx.strokeStyle = '#FDE68A';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(0, 0, c.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
        ctx.restore();
      }
      coinRaf = requestAnimationFrame(loop);
    };
    coinRaf = requestAnimationFrame(loop);

    return () => {
      if (coinRaf !== null) cancelAnimationFrame(coinRaf);
    };
  });

  // Assina novos resultados do PlinkoEngine
  $effect(() => {
    const records = $winRecords;
    if (!records.length) return;
    const latest = records[records.length - 1];
    if (latest && latest.id !== lastProcessedId) {
      lastProcessedId = latest.id;
      triggerWin(latest);
    }
  });

  // Hook de teste local para validação visual dos 3 níveis no Playwright/QA
  $effect(() => {
    if (typeof window === 'undefined') return;
    (window as unknown as { __nobrePlinkoTriggerWin?: (mult: number, val: number, bin?: number) => void }).__nobrePlinkoTriggerWin = (
      mult: number,
      val: number,
      bin = 8,
    ) => {
      triggerWin({
        id: `demo-${Date.now()}-${Math.random()}`,
        binIndex: bin,
        rowCount: 16,
        payout: { multiplier: mult, value: val },
      });
    };
  });
</script>

<!-- NÍVEL 1: FLOATING PILL (< 2.5x) — NÃO BLOQUEANTE, DENTRO DA BASE DA PIRÂMIDE -->
{#if !mediumBanner && !bigModal}
  <div class="nb-win-layer-low" aria-live="polite">
    {#each lowToasts as toast (toast.id)}
      <div
        class="nb-low-pill"
        style:left={`${toast.leftPct}%`}
        style:bottom={`${48 + toast.stackOffset}px`}
      >
        <span class="nb-low-mult">{fmtMult(toast.multiplier)}</span>
        <span class="nb-low-val">+{fmt(toast.value)} FCRED</span>
        <span class="nb-low-spark nb-ls1" aria-hidden="true"></span>
        <span class="nb-low-spark nb-ls2" aria-hidden="true"></span>
      </div>
    {/each}
  </div>
{/if}

<!-- NÍVEL 2: BANNER CELEBRAÇÃO (2.5x a 5x) — NÃO BLOQUEANTE -->
{#if mediumBanner}
  <div class="nb-win-layer-med" role="status" aria-live="polite">
    <button
      type="button"
      class="nb-med-banner"
      onclick={closeMediumBanner}
      aria-label={`Ótima jogada: +${fmt(mediumBanner.targetValue)} FCRED`}
    >
      <svg class="nb-wing nb-wing-l" viewBox="0 0 48 64" aria-hidden="true">
        <path d="M46 10 C28 14, 14 22, 4 12 C12 26, 22 30, 8 34 C18 40, 26 42, 14 50 C26 52, 38 48, 46 54 Z" fill="url(#nbWingGrad)" stroke="#FDE68A" stroke-width="1.2" />
        <defs>
          <linearGradient id="nbWingGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#FDE68A" />
            <stop offset="55%" stop-color="#D4AF37" />
            <stop offset="100%" stop-color="#7A4A1E" />
          </linearGradient>
        </defs>
      </svg>

      <div class="nb-med-plaque">
        <span class="nb-med-ribbon">ÓTIMA JOGADA!</span>
        <span class="nb-med-amount">+{fmt(mediumBanner.displayValue)} FCRED</span>
        <span class="nb-med-sub">{fmtMult(mediumBanner.multiplier)} MULTIPLICADOR</span>
      </div>

      <svg class="nb-wing nb-wing-r" viewBox="0 0 48 64" aria-hidden="true">
        <path d="M46 10 C28 14, 14 22, 4 12 C12 26, 22 30, 8 34 C18 40, 26 42, 14 50 C26 52, 38 48, 46 54 Z" fill="url(#nbWingGrad)" stroke="#FDE68A" stroke-width="1.2" />
      </svg>

      <span class="nb-med-sparks" aria-hidden="true"></span>
    </button>
  </div>
{/if}

<!-- NÍVEL 3: GRANDE GANHO MODAL (> 5x) — MODAL CENTRALIZADO -->
{#if bigModal}
  <div
    class="nb-big-backdrop"
    role="dialog"
    aria-modal="true"
    aria-label={`Grande ganho: +${fmt(bigModal.targetValue)} FCRED`}
    onclick={handleBigModalClick}
    onkeydown={(e) => {
      if (e.key === 'Escape' || e.key === 'Enter' || e.key === ' ') handleBigModalClick();
    }}
    tabindex="0"
  >
    <div class="nb-god-rays" aria-hidden="true"></div>
    <canvas bind:this={coinCanvas} class="nb-coin-canvas" aria-hidden="true"></canvas>

    <div class="nb-big-crest">
      <!-- Coroa real dourada -->
      <svg class="nb-big-crown" viewBox="0 0 96 46" aria-hidden="true">
        <path
          d="M12 38 L6 14 L28 24 L48 6 L68 24 L90 14 L84 38 Z"
          fill="url(#nbCrownGrad)"
          stroke="#FFFBEB"
          stroke-width="1.6"
          stroke-linejoin="round"
        />
        <circle cx="48" cy="6" r="4" fill="#FFFBEB" />
        <circle cx="6" cy="14" r="3" fill="#FDE68A" />
        <circle cx="90" cy="14" r="3" fill="#FDE68A" />
        <defs>
          <linearGradient id="nbCrownGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#FFFBEB" />
            <stop offset="45%" stop-color="#F5C869" />
            <stop offset="100%" stop-color="#92400E" />
          </linearGradient>
        </defs>
      </svg>

      <div class="nb-big-ribbon">GRANDE GANHO!</div>

      <div class="nb-big-shield">
        <div class="nb-big-amount">+{fmt(bigModal.displayValue)} FCRED</div>
        <div class="nb-big-ruby-badge">{fmtMult(bigModal.multiplier)} MULTIPLICADOR</div>
      </div>

      <span class="nb-big-hint">
        {bigModal.countingDone ? 'Toque para coletar' : 'Toque para acelerar'}
      </span>
    </div>
  </div>
{/if}
