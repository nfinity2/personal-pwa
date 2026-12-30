<script module lang="ts">
  import type { Meal } from '../../lib/db/schema'

  /** Kept while a recipe is edited on its own page. */
  let lastMeal: Meal = 'dinner'
  let lastSearch = ''
</script>

<script lang="ts">
  import { db } from '../../lib/db/db'
  import { live } from '../../lib/db/live'
  import type { Recipe } from '../../lib/db/schema'
  import { getSettings } from '../../lib/db/settings'
  import { eatRecipe } from '../../lib/food'
  import { addRecipeToList } from '../../lib/goods'
  import { levelOf, LEVELS, MEALS } from '../../lib/meals'
  import { attempt, setArchived } from '../../lib/recipes'
  import Sheet from '../Sheet.svelte'
  import DishArt from './DishArt.svelte'
  import ImportRecipe from './ImportRecipe.svelte'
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
  let search = $state(lastSearch)
  const words = $derived(search.toLocaleLowerCase('et').split(/[\s,]+/).filter(Boolean))
  /** Every word has to be in the name or in an ingredient. */
  const matches = (r: Recipe) => {
    const text = [r.name, ...r.ingredients.map((a) => names.get(a.ingredientId))].join(' ').toLocaleLowerCase('et')
    return words.every((w) => text.includes(w))
  }
  // A search looks at every meal, otherwise the chosen one is split by kcal.
  const groups = $derived(
    (words.length
      ? MEALS.map((m) => ({ ...m, recipes: active.filter((r) => r.meal === m.value && matches(r)) }))
      : LEVELS.map((level) => ({
          ...level, label: `${level.label} kcal`,
          recipes: active.filter((r) => r.meal === meal && levelOf(r.kcal) === level.value),
        }))
    ).filter((g) => g.recipes.length),
  )
  const avoided = $derived(new Set(data?.avoid))
  const names = $derived(new Map(data?.ingredients.map((i) => [i.id, i.name])))
  const contains = (r: Recipe) =>
    r.ingredients.filter((a) => avoided.has(a.ingredientId)).map((a) => names.get(a.ingredientId)).join(', ')
  const archived = $derived(sorted.filter((r) => r.archived))

  let openId = $state<string | null>(null)
  let error = $state('')
  let notice = $state('')
  /** Puts back what was just taken from the pantry. */
  let eaten = $state.raw<(() => Promise<void>) | null>(null)
  let busy = $state(false)

  async function eat(recipe: Recipe) {
    if (busy) return
    busy = true
    error = await attempt(async () => {
      eaten = await eatRecipe(db, recipe.id)
      notice = eaten ? 'Ained on kapist maha võetud.' : 'Kapis neid aineid polnud, midagi ei muutunud.'
    })
    busy = false
  }

  async function takeBack() {
    const undo = eaten
    if (!undo) return
    eaten = null
    error = await attempt(undo)
    notice = error ? '' : 'Tagasi võetud.'
  }

  async function buy(recipe: Recipe) {
    error = await attempt(async () => {
      eaten = null
      const added = await addRecipeToList(db, recipe.id)
      notice = added.length ? `Lisatud: ${added.join(', ')}.` : 'Kõik on juba kapis või nimekirjas.'
    })
  }

  function show(id: string) {
    openId = id
    notice = ''
    eaten = null
  }

  let importing = $state(false)
  let imported = $state.raw<{ id: string; text: string } | null>(null)

  function showImported(saved: { id: string; name: string; meal: Meal; unpriced: string[] }) {
    importing = false
    meal = lastMeal = saved.meal
    search = lastSearch = ''
    const prices = saved.meal === 'dinner' && saved.unpriced.length
      ? ` Menüüsse saab selle panna, kui Hinnad lehel on hind: ${saved.unpriced.join(', ')}.` : ''
    imported = { id: saved.id, text: `„${saved.name}“ on salvestatud.${prices}` }
    window.scrollTo(0, 0)
  }

  const open = $derived(active.find((r) => r.id === openId))

  async function archive(recipe: Recipe, value: boolean) {
    error = await attempt(() => setArchived(db, recipe.id, value))
    if (!error) openId = null
  }
</script>

{#if data}
  <input class="box search" type="search" autocomplete="off" enterkeyhint="search" aria-label="Otsi retsepti"
    placeholder="Otsi nime või koostisaine järgi" bind:value={search} oninput={() => (lastSearch = search)} />
  {#if !words.length}
  <div class="meals" role="group" aria-label="Toidukord">
    {#each MEALS as m (m.value)}
      <button type="button" aria-pressed={meal === m.value} onclick={() => (meal = lastMeal = m.value)}>{m.label}</button>
    {/each}
  </div>
  {/if}
  <div role="status">
    {#if imported}
      <p class="small notice">{imported.text}
        <button type="button" class="link" onclick={() => show(imported!.id)}>Ava retsept</button>
      </p>
    {/if}
  </div>
  {#each groups as group (group.value)}
  <h2>{group.label}</h2>
  <ul class="grid">
    {#each group.recipes as recipe (recipe.id)}
      <li>
        <button type="button" class="open" onclick={() => show(recipe.id)}>
          <span class="art"><DishArt {recipe} /></span>
          <span class="dish">{recipe.name}</span>
          <span class="muted small">
            <strong>{recipe.estimated ? '≈ ' : ''}{recipe.kcal}</strong> kcal, {recipe.minutes} min
          </span>
          {#if contains(recipe)}<span class="error small">Sisaldab: {contains(recipe)}</span>{/if}
        </button>
      </li>
    {/each}
  </ul>
  {:else}
    <p class="muted">{words.length ? 'Selliseid retsepte ei leidnud.' : 'Siin pole veel ühtegi retsepti.'}</p>
  {/each}
  <a class="btn new" href="#/toit/retseptid/uus">Lisa oma retsept</a>
  <button type="button" class="btn import" onclick={() => (importing = true)}>Too retsept lingilt või pildilt</button>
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

{#if importing && data}
  <ImportRecipe ingredients={data.ingredients} onclose={() => (importing = false)} onsaved={showImported} />
{/if}

{#if open}
  <Sheet title={open.name} onclose={() => (openId = null)}>
    <RecipeView recipe={open} ingredients={data?.ingredients ?? []} />
    <div class="edit">
      <button type="button" class="btn primary" disabled={busy} onclick={() => eat(open)}>Sõin selle</button>
      <button type="button" class="btn" onclick={() => buy(open)}>Lisa ained ostunimekirja</button>
    </div>
    <p class="small notice" role="status">{notice}
      {#if eaten}<button type="button" class="link" onclick={takeBack}>Võta tagasi</button>{/if}
    </p>
    {#if error}<p class="error small" role="alert">{error}</p>{/if}
    <a class="btn" href="#/toit/retseptid/{open.id}">Muuda</a>
    <button type="button" class="btn remove" onclick={() => archive(open, true)}>Eemalda retsept</button>
    <p class="muted small">Eemaldatud retsepti saab nimekirja lõpust taastada.</p>
  </Sheet>
{/if}

<style>
  .btn { text-decoration: none; }
  .search { height: 52px; margin-bottom: 8px; }
  .search::placeholder { color: var(--muted); }
  .meals { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); margin-bottom: 12px; background: var(--surface); border-radius: var(--radius); }
  .meals button { min-height: 48px; border-radius: var(--radius); color: var(--muted); font-weight: 600; }
  .meals [aria-pressed='true'] { background: var(--raised); color: var(--text); }
  h2 { margin: 24px 0 12px; }
  .new { margin-top: 24px; }
  .import { margin-top: 8px; }
  .edit { display: grid; gap: 8px; margin-top: 24px; }
  .notice { display: flex; flex-wrap: wrap; align-items: center; column-gap: 12px; min-height: 48px; }
  .notice .link { min-height: 48px; padding: 0; color: var(--accent); font-weight: 600; }
  .remove { margin: 10px 0 8px; }
  .grid { list-style: none; padding: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; }
  .open { display: flex; flex-direction: column; gap: 4px; width: 100%; height: 100%; padding: 12px; text-align: left; background: var(--surface); border-radius: 20px; }
  .open:active { background: var(--raised); }
  .art { align-self: center; width: 84%; margin-bottom: 8px; }
  .dish { flex: 1; font-weight: 600; line-height: 1.25; overflow-wrap: anywhere; hyphens: auto; }
  strong { color: var(--text); font-weight: 600; }
  summary { padding: 12px 0; min-height: 48px; cursor: pointer; }
  .archived { display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 4px 0; }
</style>
