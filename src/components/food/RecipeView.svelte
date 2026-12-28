<script lang="ts">
  import type { Ingredient, Recipe } from '../../lib/db/schema'

  let { recipe, ingredients }: { recipe: Recipe; ingredients: Ingredient[] } = $props()

  const byId = $derived(new Map(ingredients.map((i) => [i.id, i])))
  const steps = $derived(recipe.steps.split('\n').filter((s) => s.trim()))
</script>

<p class="muted">
  {recipe.kcal} kcal · {recipe.protein} g valku · {recipe.minutes} min{recipe.estimated ? ' · hinnanguline' : ''}
</p>

<h3>Koostisained</h3>
<ul>
  {#each recipe.ingredients as a (a.ingredientId)}
    {const ingredient = $derived(byId.get(a.ingredientId))}
    <li>
      <span>{ingredient?.name ?? 'Tundmatu aine'}</span>
      <span class="muted">{ingredient?.always ? 'alati olemas' : `${a.amount} ${ingredient?.unit ?? ''}`}</span>
    </li>
  {/each}
</ul>

{#if steps.length}
  <h3>Valmistamine</h3>
  <ol>
    {#each steps as step, i (i)}
      <li>{step}</li>
    {/each}
  </ol>
{/if}

<style>
  h3 { margin: 20px 0 6px; font-size: 17px; }
  ul { list-style: none; padding: 0; }
  ul li { display: flex; justify-content: space-between; gap: 12px; padding: 7px 0; border-top: 1px solid var(--line); }
  ul li span:last-child { text-align: right; white-space: nowrap; }
  ol { padding-left: 22px; }
  ol li { padding: 4px 0; }
</style>
