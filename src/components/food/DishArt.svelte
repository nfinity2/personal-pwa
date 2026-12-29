<script lang="ts">
  import type { Recipe } from '../../lib/db/schema'
  import { drawDish } from '../../lib/dish'

  let { recipe }: { recipe: Pick<Recipe, 'id' | 'ingredients'> } = $props()
  const id = $props.id()
  const dish = $derived(drawDish(recipe.id, recipe.ingredients))
</script>

<svg viewBox="0 0 100 100" aria-hidden="true">
  <clipPath id="{id}-food"><circle cx="50" cy="50" r="34" /></clipPath>
  <circle cx="50" cy="50" r="48" fill="#cfc9bc" />
  <circle cx="50" cy="50" r="46.5" fill="#e9e4d8" />
  <circle cx="50" cy="50" r="36" fill="#d8d2c4" />
  <circle cx="50" cy="50" r="34" fill={dish.base ?? '#e2dccf'} />
  <g clip-path="url(#{id}-food)">
    {#each dish.paths as p, i (i)}
      {#if p.line}
        <path d={p.d} fill="none" stroke="#2a1c10" stroke-opacity="0.28" stroke-width={p.line + 1} stroke-linecap="round" />
        <path d={p.d} fill="none" stroke={p.color} stroke-width={p.line} stroke-linecap="round" />
      {:else}
        <path d={p.d} fill={p.color} stroke="#2a1c10" stroke-opacity="0.28" stroke-width="0.5" />
      {/if}
    {/each}
  </g>
</svg>

<style>
  svg { display: block; width: 100%; height: auto; }
</style>
