<script lang="ts">
  import { formatShortDate } from '../../lib/dates'
  import { db } from '../../lib/db/db'
  import { live } from '../../lib/db/live'
  import { needsFreshnessCheck } from '../../lib/food'
  import { attempt, parseWhole, setPantryAmount, today } from '../../lib/recipes'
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

  let picked = $state('')
  let amount = $state('')
  let error = $state('')
  const unit = $derived(others.find((i) => i.id === picked)?.unit)

  async function add(e: SubmitEvent) {
    e.preventDefault()
    const n = parseWhole(amount)
    if (!picked || !n) {
      error = 'Vali aine ja sisesta nullist suurem täisarv.'
      return
    }
    error = await attempt(() => setPantryAmount(db, picked, n))
    if (!error) {
      picked = ''
      amount = ''
    }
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
    <label for="pantry-pick">Koostisaine</label>
    <select id="pantry-pick" class="box" bind:value={picked}>
      <option value="">Vali</option>
      {#each others as i (i.id)}
        <option value={i.id}>{i.name}</option>
      {/each}
    </select>
    <label for="pantry-amount">Kogus{unit ? ` (${unit})` : ''}</label>
    <input id="pantry-amount" class="box" type="text" inputmode="numeric" autocomplete="off" bind:value={amount} />
    <button class="btn">Lisa</button>
    <p class="error small" role="status">{error}</p>
  </form>
{/if}

<style>
  form { display: grid; gap: 8px; margin-top: 28px; }
</style>
