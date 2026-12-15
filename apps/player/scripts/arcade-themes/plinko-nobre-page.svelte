<script lang="ts">
  import LiveStatsWindow from '$lib/components/LiveStatsWindow/LiveStatsWindow.svelte';
  import Plinko from '$lib/components/Plinko';
  import WinPopups from '$lib/components/Plinko/WinPopups.svelte';
  import SettingsWindow from '$lib/components/SettingsWindow';
  import Sidebar from '$lib/components/Sidebar';
  import { winRecords } from '$lib/stores/game';
  import { setBalanceFromLocalStorage, writeBalanceToLocalStorage } from '$lib/utils/game';

  let layoutMode = $state<'desktop' | 'mobile'>('mobile');
  let shaking = $state(false);
  let shakeTimer: ReturnType<typeof setTimeout> | null = null;
  let recentHistory = $derived($winRecords.slice(-5).reverse());

  function histTier(mult: number): 'high' | 'mid' | 'low' {
    if (mult >= 10) return 'high';
    if (mult >= 1.5) return 'mid';
    return 'low';
  }

  function fmtMult(m: number): string {
    return Number.isInteger(m) ? `${m}×` : `${m.toString().replace('.', ',')}×`;
  }

  function computeLayout() {
    if (typeof window === 'undefined') return;
    const w = window.innerWidth;
    const h = window.innerHeight;
    // Detecta automaticamente desktop (widescreen >= 960px e paisagem) vs celular/retrato
    layoutMode = w >= 960 && w >= h * 1.15 ? 'desktop' : 'mobile';
  }

  $effect(() => {
    setBalanceFromLocalStorage();
    computeLayout();
    window.addEventListener('resize', computeLayout);
    window.addEventListener('orientationchange', computeLayout);
    return () => {
      window.removeEventListener('resize', computeLayout);
      window.removeEventListener('orientationchange', computeLayout);
    };
  });

  function triggerShake() {
    if (shakeTimer !== null) clearTimeout(shakeTimer);
    shaking = true;
    shakeTimer = setTimeout(() => {
      shaking = false;
      shakeTimer = null;
    }, 190);
  }

  function handleBackToMenu() {
    try {
      if (window.top && window.top !== window) {
        window.top.location.href = '/catalog';
        return;
      }
    } catch {
      // fallback seguro
    }
    window.location.href = '/catalog';
  }
</script>

<svelte:window onbeforeunload={writeBalanceToLocalStorage} />

<div
  class="nb-plinko-shell relative flex min-h-dvh w-full flex-col text-[#F2EDE7]"
  class:nb-shake={shaking}
  data-layout={layoutMode}
>
  <header class="nb-plinko-topbar">
    <button type="button" class="nb-back-btn" onclick={handleBackToMenu}>
      <span class="nb-back-arrow" aria-hidden="true">←</span>
      <span class="nb-back-label-desktop">Voltar ao Menu</span>
      <span class="nb-back-label-mobile">Menu</span>
    </button>

    <div class="nb-brand-trapezoid">
      <div class="nb-plinko-brand">
        <span class="nb-plinko-wordmark">
          <span class="nb-plinko-brand-nobre">Nobre</span><span class="nb-plinko-brand-bet">Bet</span>
        </span>
        <span class="nb-plinko-brand-sep" aria-hidden="true"></span>
        <span class="nb-plinko-brand-game">PLINKO</span>
      </div>
      <span class="nb-sparkle nb-sparkle-l1" aria-hidden="true"></span>
      <span class="nb-sparkle nb-sparkle-l2" aria-hidden="true"></span>
      <span class="nb-sparkle nb-sparkle-r1" aria-hidden="true"></span>
      <span class="nb-sparkle nb-sparkle-r2" aria-hidden="true"></span>
    </div>

    <div class="nb-topbar-spacer" aria-hidden="true"></div>
  </header>

  <main class="nb-plinko-layout">
    <div class="nb-plinko-stage relative">
      <Plinko />
      {#if recentHistory.length > 0}
        <aside class="nb-history-rail" aria-label="Histórico recente de multiplicadores">
          <span class="nb-history-title">HISTÓRICO</span>
          <div class="nb-history-pills">
            {#each recentHistory as rec (rec.id)}
              <span class="nb-hist-pill" data-tier={histTier(rec.payout.multiplier)}>
                {fmtMult(rec.payout.multiplier)}
              </span>
            {/each}
          </div>
        </aside>
      {/if}
      <WinPopups onScreenShake={triggerShake} />
    </div>
    <Sidebar />
  </main>

  <SettingsWindow />
  <LiveStatsWindow />
</div>

<style lang="postcss">
  @reference "../app.css";

  :global(body) {
    background-color: #0b0d12;
    color: #f2ede7;
  }
</style>
