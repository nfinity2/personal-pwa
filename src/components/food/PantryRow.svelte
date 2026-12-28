<script lang="ts">
  import { db } from '../../lib/db/db'
  import type { Ingredient, PantryItem } from '../../lib/db/schema'
  import { removeFromPantry } from '../../lib/goods'
  import { attempt, parseWhole, setPantryAmount } from '../../lib/recipes'

  interface Props {
    ingredient: Ingredient
    item: PantryItem
    stale: boolean
    date: string
  }
  let { ingredient, item, stale, date }: Props = $props()
  const id = $props.id()

  let draft = $state<string | null>(null)
  let error = $state('')

  async function save(amount: number) {
    error = await attempt(() =>
      amount ? setPantryAmount(db, ingredient.id, amount) : removeFromPantry(db, ingredient.id))
  }

  // Positive amounts are saved while typing. Zero removes the row, so it waits for the field to be left.
  function oninput(e: Event & { currentTarget: HTMLInputElement }) {
    draft = e.currentTarget.value
    const n = parseWhole(draft)
    if (n) void save(n)
  }

  function onblur() {
    if (draft !== null && parseWhole(draft) === 0) void save(0)
    draft = null
  }
</script>

<div class="row">
  <div>
    <label for={id}>{ingredient.name}</label>
    <p class="muted small">muudetud {date}</p>
    {#if stale}<p class="stale small">kontrolli värskust</p>{/if}
  </div>
  <span class="amount">
    <input {id} class="box num" type="text" inputmode="numeric" enterkeyhint="done" autocomplete="off"
      value={draft ?? String(item.amount)} {oninput} {onblur}
      onkeydown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
    <span class="muted unit">{ingredient.unit}</span>
  </span>
  <button type="button" class="link remove" aria-label="Eemalda {ingredient.name}" onclick={() => save(0)}>Eemalda</button>
  {#if error}<p class="error small" role="status">{error}</p>{/if}
</div>

<style>
  .row { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; column-gap: 10px; padding: 8px 0 0; }
  label { display: block; font-weight: 600; overflow-wrap: anywhere; }
  .amount { display: flex; align-items: center; gap: 6px; }
  input { width: 96px; }
  .unit { width: 24px; }
  .stale { color: var(--accent); }
  .row .remove { justify-self: start; min-width: 72px; color: var(--muted); font-size: 15px; }
  p.error { grid-column: 1 / -1; }
</style>
