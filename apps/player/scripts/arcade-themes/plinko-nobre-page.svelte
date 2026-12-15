<script lang="ts">
  import LiveStatsWindow from '$lib/components/LiveStatsWindow/LiveStatsWindow.svelte';
  import Plinko from '$lib/components/Plinko';
  import SettingsWindow from '$lib/components/SettingsWindow';
  import Sidebar from '$lib/components/Sidebar';
  import { setBalanceFromLocalStorage, writeBalanceToLocalStorage } from '$lib/utils/game';

  $effect(() => {
    setBalanceFromLocalStorage();
  });
</script>

<svelte:window onbeforeunload={writeBalanceToLocalStorage} />

<div class="nb-plinko-shell relative flex min-h-dvh w-full flex-col bg-[#0d0e10] text-[#F2EDE7]">
  <header class="nb-plinko-topbar">
    <div class="nb-plinko-brand">
      <span class="nb-plinko-wordmark"><span class="nb-plinko-brand-nobre">Nobre</span><span class="nb-plinko-brand-bet">Bet</span></span>
      <span class="nb-plinko-brand-sep" aria-hidden="true"></span>
      <span class="nb-plinko-brand-game">PLINKO</span>
    </div>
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
    background-color: #0d0e10;
    color: #f2ede7;
  }
</style>
