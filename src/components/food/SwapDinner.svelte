<script lang="ts">
  import { untrack } from 'svelte'
  import { db } from '../../lib/db/db'
  import type { Recipe } from '../../lib/db/schema'
  import { swapDinner, swapOptions } from '../../lib/food'
  import { formatCents } from '../../lib/numbers'
  import { attempt } from '../../lib/recipes'

  import DishArt from './DishArt.svelte'

  interface Props {
    weekStart: string
    date: string
    recipes: ReadonlyMap<string, Recipe>
    onswapped: () => void
  }
  let { weekStart, date, recipes, onswapped }: Props = $props()

  const options = untrack(() => swapOptions(db, weekStart, date))
  let busy = $state(false)
  let error = $state('')

  async function choose(recipeId: string) {
    if (busy) return
    busy = true
    error = await attempt(() => swapDinner(db, weekStart, date, recipeId))
    busy = false
    if (!error) onswapped()
  }

  const difference = (cents: number) =>
    cents === 0 ? 'sama hind' : `${cents > 0 ? '+' : '−'}${formatCents(Math.abs(cents))}`
</script>

{#await options then list}
  {#if list.length}
    <p class="muted small">Ostunimekiri muutub kohe. Hind on võrreldes praeguse menüüga.</p>
    <ul>
      {#each list as { recipeId, cents, planned } (recipeId)}
        <li>
          <button type="button" disabled={busy} onclick={() => choose(recipeId)}>
            {#if recipes.get(recipeId)}<span class="art"><DishArt recipe={recipes.get(recipeId)!} /></span>{/if}
            <span class="what">
              {recipes.get(recipeId)?.name}
              {#if planned}<span class="muted small">juba menüüs</span>{/if}
            </span>
            <span class="muted">{difference(cents)}</span>
          </button>
        </li>
      {/each}
    </ul>
  {:else}
    <p class="muted">Teisi sobivaid retsepte, millel kõik hinnad olemas, praegu pole.</p>
  {/if}
{:catch}
  <p class="error">Valikuid ei õnnestunud laadida.</p>
{/await}
<p class="error small" role="status">{error}</p>

<style>
  ul { list-style: none; padding: 0; margin-top: 8px; }
  li { border-top: 1px solid var(--line); }
  button { display: flex; align-items: center; justify-content: space-between; gap: 12px; width: 100%; min-height: 56px; padding: 8px 0; text-align: left; }
  .art { flex: none; width: 48px; }
  .what { flex: 1; min-width: 0; display: grid; font-weight: 600; }
  button > :last-child { flex: none; }
</style>
