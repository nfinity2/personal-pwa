<script lang="ts">
  import type { Ingredient, Recipe } from '../../lib/db/schema'

  import DishArt from './DishArt.svelte'

  let { recipe, ingredients }: { recipe: Recipe; ingredients: Ingredient[] } = $props()

  const byId = $derived(new Map(ingredients.map((i) => [i.id, i])))
  const steps = $derived(recipe.steps.split('\n').filter((s) => s.trim()))
</script>

<div class="art"><DishArt {recipe} /></div>
<dl>
  <div><dt>kcal</dt><dd>{recipe.kcal}</dd></div>
  <div><dt>g valku</dt><dd>{recipe.protein}</dd></div>
  <div><dt>min</dt><dd>{recipe.minutes}</dd></div>
</dl>
{#if recipe.estimated}<p class="muted small note">Kalorid ja valk on koostisainete järgi arvutatud hinnang.</p>{/if}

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
  .art { width: min(208px, 60%); margin: 4px auto 16px; }
  dl { display: grid; grid-template-columns: repeat(3, 1fr); text-align: center; }
  dl div { display: flex; flex-direction: column-reverse; }
  dt { color: var(--muted); font-size: 15px; }
  dd { margin: 0; font: 600 34px/1.1 var(--display); }
  .note { margin-top: 8px; text-align: center; }
  h3 { margin: 24px 0 8px; font: 600 22px/1.2 var(--display); }
  ul { list-style: none; padding: 0; }
  ul li { display: flex; justify-content: space-between; gap: 12px; padding: 7px 0; border-top: 1px solid var(--line); }
  ul li span:last-child { text-align: right; white-space: nowrap; }
  ol { padding-left: 22px; }
  ol li { padding: 4px 0; }
</style>
