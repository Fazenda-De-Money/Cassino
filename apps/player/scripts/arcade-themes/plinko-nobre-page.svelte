<script lang="ts">
  import LiveStatsWindow from '$lib/components/LiveStatsWindow/LiveStatsWindow.svelte';
  import Plinko from '$lib/components/Plinko';
  import SettingsWindow from '$lib/components/SettingsWindow';
  import Sidebar from '$lib/components/Sidebar';
  import { setBalanceFromLocalStorage, writeBalanceToLocalStorage } from '$lib/utils/game';

  $effect(() => {
    setBalanceFromLocalStorage();
  });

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

<div class="nb-plinko-shell relative flex min-h-dvh w-full flex-col text-[#F2EDE7]">
  <header class="nb-plinko-topbar">
    <button type="button" class="nb-back-btn" onclick={handleBackToMenu}>
      <span class="nb-back-arrow" aria-hidden="true">←</span>
      <span>Voltar ao Menu</span>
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
    <div class="nb-plinko-stage">
      <Plinko />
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
