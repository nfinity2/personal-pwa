<script lang="ts">
  import RestTimer from './components/RestTimer.svelte'
  import Theme from './components/Theme.svelte'
  import TabBar from './components/TabBar.svelte'
  import { db } from './lib/db/db'
  import { applyUpdate } from './lib/pwa'
  import { restEnd } from './lib/restTimer'
  import { route, subpath } from './lib/router'
  import { requestPersistence } from './lib/storage'
  import Food from './screens/Food.svelte'
  import History from './screens/History.svelte'
  import Progress from './screens/Progress.svelte'
  import Spending from './screens/Spending.svelte'
  import Settings from './screens/Settings.svelte'
  import Shopping from './screens/Shopping.svelte'
  import Today from './screens/Today.svelte'
  import Training from './screens/Training.svelte'

  void requestPersistence()
  const opened = db.open()
</script>

<Theme />

<main>
  {#await opened then}
    {#key `${$route}/${$route === 'toit' ? '' : ($subpath[0] ?? '')}`}
    <div class="page">
    {#if $route === 'tana'}
      <Today />
    {:else if $route === 'seaded'}
      <Settings />
    {:else if $route === 'trenn' && $subpath[0] === 'areng'}
      <Progress />
    {:else if $route === 'trenn' && $subpath[0] === 'ajalugu'}
      <History date={$subpath[1]} />
    {:else if $route === 'trenn'}
      <Training />
    {:else if $route === 'toit'}
      <Food />
    {:else if $route === 'pood' && $subpath[0] === 'kulutused'}
      <Spending />
    {:else}
      <Shopping />
    {/if}
    </div>
    {/key}
  {:catch}
    <h1>Andmeid ei saa avada</h1>
    <p class="soon">Sulge rakendus täielikult ja ava uuesti. Privaatses aknas andmeid salvestada ei saa.</p>
  {/await}
</main>

<!-- Not during a rest: the timer bar uses the same place. -->
{#if $applyUpdate && $restEnd === null}
  <div class="update" role="status">
    <span>Uus versioon on valmis.</span>
    <button onclick={$applyUpdate}>Uuenda</button>
  </div>
{/if}

<RestTimer />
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
