<script lang="ts">
  import { db } from '../../lib/db/db'
  import { live } from '../../lib/db/live'
  import type { Recipe } from '../../lib/db/schema'
  import { attempt, setArchived } from '../../lib/recipes'
  import Sheet from '../Sheet.svelte'
  import RecipeView from './RecipeView.svelte'

  const query = live(async () => ({
    recipes: await db.recipes.toArray(),
    ingredients: await db.ingredients.toArray(),
  }))
  const data = $derived($query)

  const sorted = $derived([...(data?.recipes ?? [])].sort((a, b) => a.name.localeCompare(b.name, 'et')))
  const active = $derived(sorted.filter((r) => !r.archived))
  const archived = $derived(sorted.filter((r) => r.archived))

  let openId = $state<string | null>(null)
  let error = $state('')
  const open = $derived(active.find((r) => r.id === openId))

  async function archive(recipe: Recipe, value: boolean) {
    error = await attempt(() => setArchived(db, recipe.id, value))
    if (!error) openId = null
  }
</script>

{#if data}
  <a class="btn primary new" href="#/toit/retseptid/uus">Uus retsept</a>
  <ul class="rows">
    {#each active as recipe (recipe.id)}
      <li>
        <button type="button" class="open" onclick={() => (openId = recipe.id)}>
          <span class="dish">{recipe.name}</span>
          <span class="muted small">
            {recipe.kcal} kcal · {recipe.protein} g valku · {recipe.minutes} min{recipe.estimated ? ' · hinnanguline' : ''}
          </span>
        </button>
      </li>
    {/each}
  </ul>
  <p class="error small" role="status">{error}</p>

  {#if archived.length}
    <details>
      <summary>Eemaldatud retseptid: {archived.length}</summary>
      <ul class="rows">
        {#each archived as recipe (recipe.id)}
          <li class="archived">
            <span>{recipe.name}</span>
            <button type="button" class="link" aria-label="Taasta {recipe.name}" onclick={() => archive(recipe, false)}>Taasta</button>
          </li>
        {/each}
      </ul>
    </details>
  {/if}
{/if}

{#if open}
  <Sheet title={open.name} onclose={() => (openId = null)}>
    <RecipeView recipe={open} ingredients={data?.ingredients ?? []} />
    <a class="btn primary edit" href="#/toit/retseptid/{open.id}">Muuda</a>
    <button type="button" class="btn remove" onclick={() => archive(open, true)}>Eemalda retsept</button>
    <p class="muted small">Eemaldatud retsepti saab nimekirja lõpust taastada.</p>
  </Sheet>
{/if}

<style>
  .btn { text-decoration: none; }
  .new { margin-bottom: 16px; }
  .edit { margin-top: 20px; }
  .remove { margin: 10px 0 8px; }
  .open { display: grid; gap: 2px; width: 100%; padding: 12px 0; text-align: left; }
  .dish { font-weight: 650; }
  summary { padding: 12px 0; min-height: 48px; cursor: pointer; }
  .archived { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 4px 0; }
</style>
