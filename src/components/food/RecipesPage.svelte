<script module lang="ts">
  import type { Meal } from '../../lib/db/schema'

  /** Kept while a recipe is edited on its own page. */
  let lastMeal: Meal = 'dinner'
</script>

<script lang="ts">
  import { db } from '../../lib/db/db'
  import { live } from '../../lib/db/live'
  import type { Recipe } from '../../lib/db/schema'
  import { getSettings } from '../../lib/db/settings'
  import { addRecipeToList } from '../../lib/goods'
  import { levelOf, LEVELS, MEALS } from '../../lib/meals'
  import { attempt, setArchived } from '../../lib/recipes'
  import Sheet from '../Sheet.svelte'
  import RecipeView from './RecipeView.svelte'

  const query = live(async () => ({
    recipes: await db.recipes.toArray(),
    ingredients: await db.ingredients.toArray(),
    avoid: (await getSettings(db)).avoidIngredients,
  }))
  const data = $derived($query)

  const sorted = $derived([...(data?.recipes ?? [])].sort((a, b) => a.name.localeCompare(b.name, 'et')))
  const active = $derived(sorted.filter((r) => !r.archived))
  let meal = $state<Meal>(lastMeal)
  const groups = $derived(
    LEVELS.map((level) => ({
      ...level, recipes: active.filter((r) => r.meal === meal && levelOf(r.kcal) === level.value),
    })).filter((g) => g.recipes.length),
  )
  const avoided = $derived(new Set(data?.avoid))
  const names = $derived(new Map(data?.ingredients.map((i) => [i.id, i.name])))
  const contains = (r: Recipe) =>
    r.ingredients.filter((a) => avoided.has(a.ingredientId)).map((a) => names.get(a.ingredientId)).join(', ')
  const archived = $derived(sorted.filter((r) => r.archived))

  let openId = $state<string | null>(null)
  let error = $state('')
  let notice = $state('')

  async function buy(recipe: Recipe) {
    error = await attempt(async () => {
      const added = await addRecipeToList(db, recipe.id)
      notice = added.length ? `Lisatud: ${added.join(', ')}.` : 'Kõik on juba kapis või nimekirjas.'
    })
  }
  const open = $derived(active.find((r) => r.id === openId))

  async function archive(recipe: Recipe, value: boolean) {
    error = await attempt(() => setArchived(db, recipe.id, value))
    if (!error) openId = null
  }
</script>

{#if data}
  <a class="btn primary new" href="#/toit/retseptid/uus">Uus retsept</a>
  <div class="meals" role="group" aria-label="Toidukord">
    {#each MEALS as m (m.value)}
      <button type="button" aria-pressed={meal === m.value} onclick={() => (meal = lastMeal = m.value)}>{m.label}</button>
    {/each}
  </div>
  {#if meal !== 'dinner'}
    <p class="muted small">Menüü koostab ainult õhtusöögid. Siinsed ained saad retsepti alt ostunimekirja lisada.</p>
  {/if}
  {#each groups as group (group.value)}
  <h2>{group.label} kcal</h2>
  <ul class="rows">
    {#each group.recipes as recipe (recipe.id)}
      <li>
        <button type="button" class="open" onclick={() => { openId = recipe.id; notice = '' }}>
          <span class="dish">{recipe.name}</span>
          <span class="muted small">
            {recipe.kcal} kcal · {recipe.protein} g valku · {recipe.minutes} min{recipe.estimated ? ' · hinnanguline' : ''}
          </span>
          {#if contains(recipe)}<span class="error small">Sisaldab: {contains(recipe)}</span>{/if}
        </button>
      </li>
    {/each}
  </ul>
  {:else}
    <p class="muted">Siin pole veel ühtegi retsepti.</p>
  {/each}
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
    <button type="button" class="btn primary edit" onclick={() => buy(open)}>Lisa ained ostunimekirja</button>
    <p class="small" role="status">{notice}</p>
    <a class="btn" href="#/toit/retseptid/{open.id}">Muuda</a>
    <button type="button" class="btn remove" onclick={() => archive(open, true)}>Eemalda retsept</button>
    <p class="muted small">Eemaldatud retsepti saab nimekirja lõpust taastada.</p>
  </Sheet>
{/if}

<style>
  .btn { text-decoration: none; }
  .meals { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); margin-bottom: 12px; background: var(--surface); border: 1px solid var(--line); border-radius: 10px; }
  .meals button { min-height: 48px; border-radius: 9px; color: var(--muted); font-weight: 600; }
  .meals [aria-pressed='true'] { background: var(--raised); color: var(--accent); }
  h2 { margin: 20px 0 8px; font-size: 17px; }
  .new { margin-bottom: 16px; }
  .edit { margin-top: 20px; }
  .remove { margin: 10px 0 8px; }
  .open { display: grid; gap: 2px; width: 100%; padding: 12px 0; text-align: left; }
  .dish { font-weight: 650; }
  summary { padding: 12px 0; min-height: 48px; cursor: pointer; }
  .archived { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 4px 0; }
</style>
