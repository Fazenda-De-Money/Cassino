<script lang="ts">
  import { autoBetIntervalMs, rowCountOptions } from '$lib/constants/game';
  import {
    balance,
    betAmount,
    betAmountOfExistingBalls,
    plinkoEngine,
    riskLevel,
    rowCount,
    winRecords,
  } from '$lib/stores/game';
  import { isGameSettingsOpen, isLiveStatsOpen } from '$lib/stores/layout';
  import { RiskLevel } from '$lib/types';

  const BET_STEPS = [0.5, 1, 2, 5, 10, 25, 50, 100, 250, 500];
  const RISK_ORDER: RiskLevel[] = [RiskLevel.LOW, RiskLevel.MEDIUM, RiskLevel.HIGH];
  const RISK_LABELS: Record<RiskLevel, string> = {
    [RiskLevel.LOW]: 'BAIXO',
    [RiskLevel.MEDIUM]: 'MÉDIO',
    [RiskLevel.HIGH]: 'ALTO',
  };

  let isAutoRunning = $state(false);
  let autoBetInterval: ReturnType<typeof setInterval> | null = $state(null);
  let spinCount = $state(0);
  let winFlash = $state(false);
  let lastWinId = $state<string | null>(null);

  let isBetAmountNegative = $derived($betAmount <= 0);
  let isBetExceedBalance = $derived($betAmount > $balance);
  let isDropBallDisabled = $derived(
    $plinkoEngine === null || isBetAmountNegative || isBetExceedBalance,
  );
  let hasOutstandingBalls = $derived(Object.keys($betAmountOfExistingBalls).length > 0);
  let lastWin = $derived($winRecords.length > 0 ? $winRecords[$winRecords.length - 1] : null);

  $effect(() => {
    if (lastWin && lastWin.id !== lastWinId) {
      lastWinId = lastWin.id;
      if (lastWin.payout.value > 0) {
        winFlash = true;
        const t = setTimeout(() => (winFlash = false), 320);
        return () => clearTimeout(t);
      }
    }
  });

  function fmt(v: number): string {
    return v.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function stopAuto() {
    if (autoBetInterval !== null) {
      clearInterval(autoBetInterval);
      autoBetInterval = null;
    }
    isAutoRunning = false;
  }

  function toggleAuto() {
    if (isAutoRunning) {
      stopAuto();
      return;
    }
    if (isDropBallDisabled) return;
    isAutoRunning = true;
    spinCount += 1;
    $plinkoEngine?.dropBall();
    autoBetInterval = setInterval(() => {
      if ($betAmount > $balance || $betAmount <= 0) {
        stopAuto();
        return;
      }
      spinCount += 1;
      $plinkoEngine?.dropBall();
    }, autoBetIntervalMs);
  }

  function handleDropClick() {
    if (isAutoRunning) {
      stopAuto();
      return;
    }
    spinCount += 1;
    $plinkoEngine?.dropBall();
  }

  function stepRows(dir: -1 | 1) {
    if (hasOutstandingBalls || isAutoRunning) return;
    const idx = rowCountOptions.indexOf($rowCount);
    const nextIdx = Math.max(0, Math.min(rowCountOptions.length - 1, idx + dir));
    $rowCount = rowCountOptions[nextIdx]!;
  }

  function cycleRisk() {
    if (hasOutstandingBalls || isAutoRunning) return;
    const idx = RISK_ORDER.indexOf($riskLevel);
    $riskLevel = RISK_ORDER[(idx + 1) % RISK_ORDER.length]!;
  }

  function stepBet(dir: -1 | 1) {
    if (isAutoRunning) return;
    const cur = $betAmount;
    if (dir > 0) {
      const next = BET_STEPS.find((s) => s > cur + 0.001) ?? Math.min(1000, cur * 2);
      $betAmount = Math.min($balance > 0 ? $balance : next, parseFloat(next.toFixed(2)));
    } else {
      const prev = [...BET_STEPS].reverse().find((s) => s < cur - 0.001) ?? 0.5;
      $betAmount = Math.max(0.5, parseFloat(prev.toFixed(2)));
    }
  }

  function halfBet() {
    if (isAutoRunning) return;
    $betAmount = Math.max(0.5, parseFloat(($betAmount / 2).toFixed(2)));
  }

  function doubleBet() {
    if (isAutoRunning) return;
    const next = parseFloat(($betAmount * 2).toFixed(2));
    $betAmount = $balance > 0 ? Math.min($balance, next) : next;
  }

  function refillDemo() {
    $balance = parseFloat(($balance + 1000).toFixed(2));
  }
</script>

<aside class="nb-dock" aria-label="Controles Plinko NobreBet">
  <!-- Faixa compacta de último prêmio -->
  <div class="nb-prize-strip" aria-live="polite">
    <span class="nb-prize-label">PRÊMIO</span>
    <span class="nb-prize-val" class:nb-val-flash={winFlash}>
      {lastWin ? `${fmt(lastWin.payout.value)} FCRED` : '0,00 FCRED'}
    </span>
    {#if lastWin}
      <span class="nb-prize-mult">{lastWin.payout.multiplier}×</span>
    {/if}
  </div>
  <div class="nb-glow-divider" aria-hidden="true"></div>

  <!-- Linha 1: 3 pílulas com borda bronze (Linhas | Risco | Valor/Bola) -->
  <div class="nb-pills-row">
    <div class="nb-pill" class:nb-disabled={hasOutstandingBalls || isAutoRunning}>
      <button
        type="button"
        class="nb-pill-step"
        aria-label="Diminuir linhas"
        disabled={hasOutstandingBalls || isAutoRunning || $rowCount <= rowCountOptions[0]}
        onclick={() => stepRows(-1)}
      >−</button>
      <div class="nb-pill-center">
        <span class="nb-pill-num">{$rowCount}</span>
        <span class="nb-pill-sub">LINHAS</span>
      </div>
      <button
        type="button"
        class="nb-pill-step"
        aria-label="Aumentar linhas"
        disabled={hasOutstandingBalls || isAutoRunning || $rowCount >= rowCountOptions[rowCountOptions.length - 1]}
        onclick={() => stepRows(1)}
      >+</button>
    </div>

    <button
      type="button"
      class="nb-pill nb-pill-risk"
      class:nb-disabled={hasOutstandingBalls || isAutoRunning}
      disabled={hasOutstandingBalls || isAutoRunning}
      aria-label={`Alterar risco (atual: ${RISK_LABELS[$riskLevel]})`}
      onclick={cycleRisk}
    >
      <div class="nb-pill-center">
        <span class="nb-pill-sub">RISCO</span>
        <span class="nb-pill-accent">{RISK_LABELS[$riskLevel]}</span>
      </div>
      <svg class="nb-chev" viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
        <path d="M4 6l4 4 4-4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </button>

    <div class="nb-pill" class:nb-disabled={isAutoRunning}>
      <button
        type="button"
        class="nb-pill-step"
        aria-label="Diminuir aposta"
        disabled={isAutoRunning || $betAmount <= 0.5}
        onclick={() => stepBet(-1)}
      >−</button>
      <div class="nb-pill-center">
        <span class="nb-pill-num">{fmt($betAmount)} F</span>
        <span class="nb-pill-sub">/BOLA</span>
      </div>
      <button
        type="button"
        class="nb-pill-step"
        aria-label="Aumentar aposta"
        disabled={isAutoRunning || $betAmount >= $balance}
        onclick={() => stepBet(1)}
      >+</button>
    </div>
  </div>

  <!-- Linha 2: Botão central JOGAR com anéis concêntricos + abas D-shaped laterais -->
  <div class="nb-action-row">
    <button
      type="button"
      class="nb-side-pill nb-tab-left"
      class:nb-side-active={$isLiveStatsOpen}
      aria-label="Estatísticas ao vivo"
      onclick={() => ($isLiveStatsOpen = !$isLiveStatsOpen)}
    >
      <span class="nb-info-i" aria-hidden="true">i</span>
    </button>

    <div class="nb-center-cluster">
      <button
        type="button"
        class="nb-round-btn"
        aria-label="Metade da aposta"
        disabled={isAutoRunning || $betAmount <= 0.5}
        onclick={halfBet}
      >−</button>

      <div class="nb-drop-wrap">
        <button
          type="button"
          class="nb-drop-btn"
          class:nb-drop-auto={isAutoRunning}
          disabled={isDropBallDisabled && !isAutoRunning}
          aria-label={isAutoRunning ? 'Parar modo automático' : 'Jogar — soltar bola'}
          onclick={handleDropClick}
        >
          <span class="nb-drop-orbit" aria-hidden="true"></span>
          <span class="nb-drop-inner">
            {#if isAutoRunning}
              <svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true">
                <rect x="6" y="6" width="12" height="12" rx="2.5" fill="currentColor" />
              </svg>
            {:else}
              <svg
                class="nb-drop-icon"
                style:transform={`rotate(${spinCount * 180}deg)`}
                viewBox="0 0 24 24"
                width="26"
                height="26"
                aria-hidden="true"
              >
                <path
                  d="M19.5 11.5a7.5 7.5 0 0 0-12.8-5.3L5 8M5 4v4h4M4.5 12.5a7.5 7.5 0 0 0 12.8 5.3L19 16m0 4v-4h-4"
                  fill="none"
                  stroke="currentColor"
                  stroke-width="2.2"
                  stroke-linecap="round"
                  stroke-linejoin="round"
                />
              </svg>
            {/if}
          </span>
        </button>
        <span class="nb-jogar-label">{isAutoRunning ? 'PARAR' : 'JOGAR'}</span>
      </div>

      <button
        type="button"
        class="nb-round-btn"
        aria-label="Dobrar aposta"
        disabled={isAutoRunning || $betAmount >= $balance}
        onclick={doubleBet}
      >+</button>
    </div>

    <div class="nb-right-tools">
      <button
        type="button"
        class="nb-auto-chip"
        class:nb-side-active={isAutoRunning}
        aria-label={isAutoRunning ? 'Parar automático' : 'Ativar modo automático'}
        onclick={toggleAuto}
      >
        {isAutoRunning ? 'PARAR' : 'AUTO'}
      </button>
      <button
        type="button"
        class="nb-side-pill nb-tab-right"
        class:nb-side-active={$isGameSettingsOpen}
        aria-label="Configurações do jogo"
        onclick={() => ($isGameSettingsOpen = !$isGameSettingsOpen)}
      >
        <svg viewBox="0 0 18 18" width="16" height="16" aria-hidden="true">
          <path d="M2.5 5h13M2.5 9h13M2.5 13h13" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" />
        </svg>
      </button>
    </div>
  </div>

  <!-- Linha 3: Barra de carteira rebaixada (Crédito + Aposta em FCRED) -->
  <div class="nb-hud-capsule">
    <div class="nb-hud-cell">
      <svg class="nb-hud-icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <ellipse cx="12" cy="7" rx="7" ry="3" fill="none" stroke="currentColor" stroke-width="1.8" />
        <path d="M5 7v5c0 1.7 3.1 3 7 3s7-1.3 7-3V7M5 12v5c0 1.7 3.1 3 7 3s7-1.3 7-3v-5" fill="none" stroke="currentColor" stroke-width="1.8" />
      </svg>
      <div class="nb-hud-text">
        <span class="nb-hud-label">CRÉDITO</span>
        <span class="nb-hud-val" class:nb-val-flash={winFlash}>{fmt($balance)} FCRED</span>
      </div>
      {#if $balance < $betAmount}
        <button type="button" class="nb-refill-btn" onclick={refillDemo}>+1.000</button>
      {/if}
    </div>

    <span class="nb-hud-sep" aria-hidden="true"></span>

    <div class="nb-hud-cell nb-hud-right">
      <svg class="nb-hud-icon" viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
        <circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" stroke-width="1.8" />
        <circle cx="12" cy="12" r="4.2" fill="none" stroke="currentColor" stroke-width="1.6" />
        <path d="M12 3.5v4.3M12 16.2v4.3M3.5 12h4.3M16.2 12h4.3" stroke="currentColor" stroke-width="1.8" />
      </svg>
      <div class="nb-hud-text">
        <span class="nb-hud-label">APOSTA</span>
        <span class="nb-hud-val">{fmt($betAmount)} FCRED</span>
      </div>
    </div>
  </div>
</aside>
