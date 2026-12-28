<script lang="ts">
  import TabBar from './components/TabBar.svelte'
  import { db } from './lib/db/db'
  import { applyUpdate } from './lib/pwa'
  import { route } from './lib/router'
  import { requestPersistence } from './lib/storage'
  import Settings from './screens/Settings.svelte'
  import Today from './screens/Today.svelte'

  void requestPersistence()
  const opened = db.open()
</script>

<main>
  {#await opened then}
    {#if $route === 'tana'}
      <Today />
    {:else if $route === 'seaded'}
      <Settings />
    {:else if $route === 'trenn'}
      <h1>Trenn</h1>
      <p class="muted soon">Treeningpäevad jõuavad siia 2. etapis.</p>
    {:else if $route === 'toit'}
      <h1>Toit</h1>
      <p class="muted soon">Menüü, retseptid ja hinnad jõuavad siia 4. etapis.</p>
    {:else}
      <h1>Pood</h1>
      <p class="muted soon">Ostunimekiri jõuab siia 4. etapis.</p>
    {/if}
  {:catch}
    <h1>Andmeid ei saa avada</h1>
    <p class="soon">Sulge rakendus täielikult ja ava uuesti. Privaatses aknas andmeid salvestada ei saa.</p>
  {/await}
</main>

{#if $applyUpdate}
  <div class="update" role="status">
    <span>Uus versioon on valmis.</span>
    <button onclick={$applyUpdate}>Uuenda</button>
  </div>
{/if}

<TabBar current={$route === 'seaded' ? 'tana' : $route} />

<style>
  .soon { margin-top: 12px; }
  .update {
    position: fixed;
    inset: auto 12px calc(env(safe-area-inset-bottom) + var(--tabbar) + 12px);
    max-width: 536px;
    margin: 0 auto;
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 4px 4px 4px 18px;
    background: var(--raised);
    border-radius: var(--radius);
  }
  .update button { min-height: 48px; padding: 0 16px; color: var(--accent); font-weight: 650; }
</style>
