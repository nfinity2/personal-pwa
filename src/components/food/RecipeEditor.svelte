<script lang="ts">
  import { untrack } from 'svelte'
  import { db } from '../../lib/db/db'
  import type { Ingredient } from '../../lib/db/schema'
  import { attempt, saveRecipe, toDraft, type RecipeDraft } from '../../lib/recipes'
  import { MEALS } from '../../lib/meals'
  import TextField from '../TextField.svelte'
  import IngredientSheet from './IngredientSheet.svelte'

  let { id }: { id: string | null } = $props()

  // Loaded once, not live: the draft must not change under the user's hands.
  let draft = $state<RecipeDraft>()
  let ingredients = $state.raw<Ingredient[]>([])
  let missing = $state(false)
  let error = $state('')
  let busy = $state(false)
  let creating = $state(false)

  async function load(recipeId: string | null) {
    ingredients = await db.ingredients.toArray()
    const recipe = recipeId === null ? undefined : await db.recipes.get(recipeId)
    if (recipeId !== null && !recipe) missing = true
    else draft = toDraft(recipe)
  }
  untrack(() => load(id)).catch((err) => {
    console.error(err)
    error = 'Retsepti ei saanud avada.'
  })

  const byId = $derived(new Map(ingredients.map((i) => [i.id, i])))
  const addable = $derived(
    ingredients
      .filter((i) => !draft?.ingredients.some((a) => a.ingredientId === i.id))
      .sort((a, b) => a.name.localeCompare(b.name, 'et')),
  )

  function addIngredient(ingredientId: string) {
    if (!ingredientId || !draft) return
    const amount = byId.get(ingredientId)?.always ? '1' : ''
    draft.ingredients.push({ ingredientId, amount })
  }

  async function created(ingredientId: string) {
    creating = false
    ingredients = await db.ingredients.toArray()
    addIngredient(ingredientId)
  }

  async function save(e: SubmitEvent) {
    e.preventDefault()
    if (!draft || busy) return
    busy = true
    const value = $state.snapshot(draft)
    error = await attempt(() => saveRecipe(db, value))
    busy = false
    if (!error) location.hash = '#/toit/retseptid'
  }

  const numbers = [
    { key: 'kcal', label: 'Kalorid (kcal)' },
    { key: 'protein', label: 'Valk (g)' },
    { key: 'minutes', label: 'Aeg (min)' },
  ] as const
</script>

<h2>{id === null ? 'Uus retsept' : 'Muuda retsepti'}</h2>

{#if draft}
  <form onsubmit={save} oninput={() => (error = '')} novalidate>
    <TextField label="Nimi" bind:value={draft.name} />
    <div class="number">
      <label for="recipe-meal">Toidukord</label>
      <select id="recipe-meal" class="box meal" bind:value={draft.meal}>
        {#each MEALS as m (m.value)}<option value={m.value}>{m.label}</option>{/each}
      </select>
    </div>
    {#each numbers as field (field.key)}
      <div class="number">
        <label for="recipe-{field.key}">{field.label}</label>
        <input id="recipe-{field.key}" class="box num" type="text" inputmode="numeric" autocomplete="off"
          bind:value={draft[field.key]} />
      </div>
    {/each}

    <h3>Koostisained ühele portsjonile</h3>
    <ul class="rows">
      {#each draft.ingredients as amount, index (amount.ingredientId)}
        {const ingredient = $derived(byId.get(amount.ingredientId))}
        {const label = $derived(ingredient?.name ?? 'Tundmatu aine')}
        <li>
          <span class="name">{label}</span>
          {#if ingredient?.always}
            <span class="muted small">alati olemas</span>
          {:else}
            <input class="box num amount" type="text" inputmode="numeric" autocomplete="off"
              aria-label="{label}, kogus ({ingredient?.unit ?? ''})" bind:value={amount.amount} />
            <span class="muted unit">{ingredient?.unit}</span>
          {/if}
          <button type="button" class="remove" aria-label="Eemalda {label}"
            onclick={() => draft?.ingredients.splice(index, 1)}>×</button>
        </li>
      {/each}
    </ul>

    <label for="recipe-add">Lisa koostisaine</label>
    <select id="recipe-add" class="box" value=""
      onchange={(e) => { addIngredient(e.currentTarget.value); e.currentTarget.value = '' }}>
      <option value="">Vali</option>
      {#each addable as i (i.id)}
        <option value={i.id}>{i.name}</option>
      {/each}
    </select>
    <button type="button" class="link" onclick={() => (creating = true)}>Uus koostisaine</button>

    <TextField label="Valmistamine (iga samm eraldi real)" multiline bind:value={draft.steps} />

    <p class="error" role="alert">{error}</p>
    <button class="btn primary" disabled={busy}>Salvesta</button>
    <a class="btn" href="#/toit/retseptid">Loobu</a>
  </form>
{:else if missing}
  <p>Seda retsepti pole.</p>
  <a class="link" href="#/toit/retseptid">Tagasi retseptide juurde</a>
{:else}
  <p class="error" role="status">{error}</p>
{/if}

{#if creating}
  <IngredientSheet oncreated={created} onclose={() => (creating = false)} />
{/if}

<style>
  form { display: grid; gap: 8px; margin-top: 8px; }
  h3 { font-size: 17px; margin-top: 12px; }
  .number { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  .number input { width: 112px; }
  .number .meal { width: 160px; }
  li { display: flex; align-items: center; gap: 8px; padding: 6px 0; }
  .name { flex: 1; min-width: 0; overflow-wrap: anywhere; }
  li .amount { width: 76px; flex: none; }
  .unit { width: 22px; }
  .remove { flex: none; width: 48px; height: 48px; font-size: 26px; color: var(--muted); }
  .link { justify-self: start; }
  a.btn { color: inherit; text-decoration: none; }
</style>
