<script lang="ts">
  import { formatShortDate } from '../../lib/dates'
  import { db } from '../../lib/db/db'
  import { live } from '../../lib/db/live'
  import { needsFreshnessCheck } from '../../lib/food'
  import { addPantryText } from '../../lib/goods'
  import { attempt, today } from '../../lib/recipes'
  import PantryRow from './PantryRow.svelte'

  const query = live(async () => ({
    ingredients: await db.ingredients.toArray(),
    pantry: await db.pantry.toArray(),
  }))
  const data = $derived($query)

  const stocked = $derived(
    (data?.ingredients ?? [])
      .filter((i) => !i.always)
      .sort((a, b) => a.name.localeCompare(b.name, 'et')),
  )
  const rows = $derived(
    stocked.flatMap((ingredient) => {
      const item = data?.pantry.find((p) => p.ingredientId === ingredient.id)
      return item ? [{ ingredient, item }] : []
    }),
  )
  const others = $derived(stocked.filter((i) => !rows.some((r) => r.ingredient.id === i.id)))

  let text = $state('')
  let saved = $state('')
  let errors = $state<string[]>([])
  let box = $state<HTMLTextAreaElement>()

  async function add(e: SubmitEvent) {
    e.preventDefault()
    saved = ''
    const failure = await attempt(async () => {
      const result = await addPantryText(db, text)
      // Lines that need fixing stay in the box.
      text = result.failed.map((f) => f.line).join('\n')
      errors = result.failed.map((f) => `${f.line}: ${f.reason}`)
      if (result.saved.length) saved = `Lisatud: ${result.saved.join(', ')}.`
    })
    if (failure) errors = [failure]
  }

  function insert(name: string) {
    text = `${text.trimEnd()}${text.trim() ? '\n' : ''}${name} `
    box?.focus()
  }
</script>

{#if data}
  {#if rows.length}
    <ul class="rows">
      {#each rows as { ingredient, item } (ingredient.id)}
        <li>
          <PantryRow {ingredient} {item} stale={needsFreshnessCheck(item, ingredient, $today)}
            date={formatShortDate(item.updated)} />
        </li>
      {/each}
    </ul>
  {:else}
    <p class="muted">Kapp on tühi.</p>
  {/if}

  <form onsubmit={add}>
    <h2>Lisa kappi</h2>
    <label for="pantry-text">Kirjuta, mis sul on, iga asi eraldi reale</label>
    <textarea id="pantry-text" class="box" rows="4" autocomplete="off" placeholder={'Riis 500 g\nKülmutatud pitsa 2 tk\nLeib'}
      bind:this={box} bind:value={text}></textarea>
    <button class="btn" disabled={!text.trim()}>Lisa</button>
    <p class="small" role="status">{saved}</p>
    {#each errors as error (error)}<p class="error small" role="alert">{error}</p>{/each}
  </form>
  {#if others.length}
    <details>
      <summary>Ained, mida menüü oskab kasutada</summary>
      <div class="names">
        {#each others as i (i.id)}
          <button type="button" onclick={() => insert(i.name)}>{i.name}</button>
        {/each}
      </div>
    </details>
  {/if}
{/if}

<style>
  form { display: grid; gap: 8px; margin-top: 28px; }
  textarea.box { height: auto; padding: 12px; resize: vertical; }
  textarea::placeholder { color: var(--muted); }
  summary { display: flex; align-items: center; min-height: 48px; color: var(--accent); font-weight: 600; cursor: pointer; }
  .names { display: flex; flex-wrap: wrap; gap: 8px; }
  .names button { min-height: 48px; padding: 0 14px; border: 1px solid var(--line); border-radius: 10px; }
</style>
