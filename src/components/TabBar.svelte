<script lang="ts">
  import type { Route } from '../lib/router'
  import Icon from './Icon.svelte'

  let { current }: { current: Route } = $props()

  const tabs = [
    { id: 'tana', label: 'Täna' },
    { id: 'trenn', label: 'Trenn' },
    { id: 'toit', label: 'Toit' },
    { id: 'pood', label: 'Pood' },
  ] as const
</script>

<nav aria-label="Põhimenüü">
  {#each tabs as tab (tab.id)}
    <a href="#/{tab.id}" aria-current={current === tab.id ? 'page' : undefined}>
      <span class="icon"><Icon name={tab.id} /></span>
      {tab.label}
    </a>
  {/each}
</nav>

<style>
  nav {
    position: fixed;
    inset: auto 0 0;
    display: flex;
    justify-content: center;
    padding: 0 env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);
    background: var(--surface);
  }
  a {
    flex: 1;
    max-width: 140px;
    height: var(--tabbar);
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 2px;
    color: var(--muted);
    font-size: 12px;
    font-weight: 600;
    text-decoration: none;
    touch-action: manipulation;
    -webkit-touch-callout: none;
  }
  .icon { display: grid; place-items: center; width: 56px; height: 30px; border-radius: 15px; transition: background-color 0.15s; }
  a[aria-current] { color: var(--text); }
  a[aria-current] .icon { background: var(--accent); color: var(--on-accent); }
  a:focus-visible { outline-offset: -4px; }
</style>
