<script lang="ts">
  import MenuPage from '../components/food/MenuPage.svelte'
  import PantryPage from '../components/food/PantryPage.svelte'
  import PricesPage from '../components/food/PricesPage.svelte'
  import RecipeEditor from '../components/food/RecipeEditor.svelte'
  import RecipesPage from '../components/food/RecipesPage.svelte'
  import { subpath } from '../lib/router'

  const pages = [
    { id: '', label: 'Menüü' },
    { id: 'retseptid', label: 'Retseptid' },
    { id: 'kapp', label: 'Kapp' },
    { id: 'hinnad', label: 'Hinnad' },
  ]
  const page = $derived(pages.some((p) => p.id === $subpath[0]) ? $subpath[0]! : '')
</script>

<div class="food">
  <h1>Toit</h1>
  <nav aria-label="Toidu alajaotused">
    {#each pages as p (p.id)}
      <a href={p.id ? `#/toit/${p.id}` : '#/toit'} aria-current={page === p.id ? 'page' : undefined}>{p.label}</a>
    {/each}
  </nav>

  {#if page === 'retseptid' && $subpath[1]}
    {#key $subpath[1]}
      <RecipeEditor id={$subpath[1] === 'uus' ? null : $subpath[1]} />
    {/key}
  {:else if page === 'retseptid'}
    <RecipesPage />
  {:else if page === 'kapp'}
    <PantryPage />
  {:else if page === 'hinnad'}
    <PricesPage />
  {:else}
    <MenuPage />
  {/if}
</div>

<style>
  nav {
    display: flex;
    margin: 16px 0 20px;
    background: var(--surface);
    border-radius: var(--radius);
  }
  nav a {
    flex: 1 1 auto;
    display: grid;
    place-items: center;
    min-height: 48px;
    padding: 0 4px;
    border-radius: var(--radius);
    color: var(--muted);
    font-size: 15px;
    font-weight: 600;
    text-decoration: none;
    touch-action: manipulation;
  }
  nav a[aria-current] { background: var(--raised); color: var(--text); }

  /* Controls shared by the food pages. :where keeps them easy to override. */
  :global(:where(.food) .box) {
    width: 100%;
    min-width: 0;
    height: 48px;
    padding: 0 12px;
    font: inherit;
    color: inherit;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: 10px;
    scroll-margin: 80px 0 180px;
  }
  :global(:where(.food) .box[aria-invalid='true']) { border-color: var(--danger); }
  :global(:where(.food) .num) { text-align: right; }
  :global(:where(.food) .link) {
    display: inline-flex;
    align-items: center;
    min-height: 48px;
    padding: 0;
    color: var(--accent);
    font-weight: 600;
    text-decoration: none;
  }
  :global(:where(.food) .rows) { list-style: none; padding: 0 16px; background: var(--surface); border-radius: 20px; }
  :global(:where(.food) .rows .box) { background: var(--bg); }
  :global(:where(.food) .rows > li + li) { border-top: 1px solid var(--line); }
</style>
