<script lang="ts">
  import { formatShortDate } from '../../lib/dates'
  import { db } from '../../lib/db/db'
  import type { Ingredient, Package } from '../../lib/db/schema'
  import { savePrice } from '../../lib/food'
  import { formatMoney } from '../../lib/numbers'
  import { attempt, isPricePrefix, parsePrice } from '../../lib/recipes'

  interface Props {
    pack: Package
    ingredient: Ingredient
    /** Approximate price in cents, used until the user enters one. */
    typical: number | null
    onnext: (input: HTMLInputElement) => void
    onsize: () => void
  }
  let { pack, ingredient, typical, onnext, onsize }: Props = $props()
  const id = $props.id()

  // While editing, keep the typed text so that saving never rewrites it.
  let draft = $state<string | null>(null)
  let invalid = $state(false)
  let error = $state('')
  const shown = $derived(pack.priceCents === null ? '' : formatMoney(pack.priceCents / 100))

  // Save on every valid keystroke: iOS may close the app before blur fires.
  async function oninput(e: Event & { currentTarget: HTMLInputElement }) {
    draft = e.currentTarget.value
    const cents = parsePrice(draft)
    invalid = cents === undefined && !isPricePrefix(draft)
    if (cents !== undefined) error = await attempt(() => savePrice(db, pack.id, cents))
  }

  function onblur() {
    // A leftover such as "0" was never saved; say so instead of silently reverting.
    if (draft !== null && parsePrice(draft) === undefined) error = 'Hind jäi salvestamata. Sisesta näiteks 1,25.'
    draft = null
    invalid = false
  }
</script>

<div class="row">
  <label for={id}>{ingredient.name}</label>
  <span class="price">
    <input {id} class="box num" type="text" inputmode="decimal" enterkeyhint="next" autocomplete="off"
      placeholder={typical === null ? undefined : `≈ ${formatMoney(typical / 100)}`}
      value={draft ?? shown} aria-invalid={invalid} {oninput} {onblur} onfocus={() => (error = '')}
      onkeydown={(e) => {
        if (e.key !== 'Enter') return
        e.preventDefault()
        onnext(e.currentTarget)
      }} />
    <span class="muted">€</span>
  </span>
  <span class="meta">
    <button type="button" class="size" onclick={onsize}
      aria-label="Muuda pakendit: {ingredient.name}, {pack.size} {ingredient.unit}">
      {pack.size} {ingredient.unit}
    </button>
    {#if pack.priceDate}<span class="muted small">sisestatud {formatShortDate(pack.priceDate)}</span>{/if}
  </span>
  {#if invalid}<p class="error small">Sisesta hind näiteks 1,25.</p>{/if}
  {#if error}<p class="error small" role="status">{error}</p>{/if}
</div>

<style>
  .row { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: center; column-gap: 10px; padding: 6px 0; }
  label { display: flex; align-items: center; min-height: 48px; overflow-wrap: anywhere; font-weight: 600; }
  .price { display: flex; align-items: center; gap: 6px; }
  input { width: 96px; }
  .meta { grid-column: 1 / -1; display: flex; flex-wrap: wrap; align-items: center; gap: 2px 12px; }
  .size { min-width: 72px; min-height: 48px; padding: 0 12px; border: 1px solid var(--line); border-radius: 10px; font-size: 15px; }
  p { grid-column: 1 / -1; }
</style>
