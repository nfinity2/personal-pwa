<script lang="ts">
  import { db } from '../../lib/db/db'
  import { live } from '../../lib/db/live'
  import type { Ingredient, Package, Store } from '../../lib/db/schema'
  import { getSettings } from '../../lib/db/settings'
  import { STORES } from '../../lib/recipes'
  import Segmented from '../Segmented.svelte'
  import PackageSheet from './PackageSheet.svelte'
  import PriceRow from './PriceRow.svelte'

  const query = live(async () => ({
    settings: await getSettings(db),
    ingredients: await db.ingredients.toArray(),
    packages: await db.packages.toArray(),
    recipes: await db.recipes.toArray(),
  }))
  const data = $derived($query)

  // Local choice only: the setting stays as it is.
  let chosen = $state<Store | null>(null)
  const store = $derived(chosen ?? data?.settings.store ?? null)
  let editing = $state<string | null>(null)

  const ingredients = $derived(new Map(data?.ingredients.map((i) => [i.id, i])))
  const rows = $derived(
    (data?.packages ?? []).filter((p) => p.store === store && ingredients.get(p.ingredientId)?.always === false),
  )
  const done = $derived(rows.filter((p) => p.priceCents !== null).length)

  // The order is fixed on entering a store, so rows never move while prices are typed.
  let snapshot: { store: Store; rank: Map<string, number> } | null = null
  const sorted = $derived.by(() => {
    if (!store) return []
    const name = (p: Package) => ingredients.get(p.ingredientId)!.name
    const byName = (a: Package, b: Package) => name(a).localeCompare(name(b), 'et') || a.size - b.size
    if (snapshot?.store !== store) {
      const first = [...rows].sort(
        (a, b) => Number(a.priceCents !== null) - Number(b.priceCents !== null) || byName(a, b),
      )
      snapshot = { store, rank: new Map(first.map((p, i) => [p.id, i])) }
    }
    const { rank } = snapshot
    // A package added later goes right after its siblings.
    const place = (p: Package) => {
      const own = rank.get(p.id)
      if (own !== undefined) return own
      const known = rows.flatMap((o) => (o.ingredientId === p.ingredientId ? (rank.get(o.id) ?? []) : []))
      return known.length ? Math.max(...known) + 0.5 : rank.size
    }
    return [...rows].sort((a, b) => place(a) - place(b) || byName(a, b))
  })

  const open = $derived(rows.find((p) => p.id === editing))
  const openIngredient = $derived<Ingredient | undefined>(open && ingredients.get(open.ingredientId))

  function next(input: HTMLInputElement) {
    const all = [...input.closest('ul')!.querySelectorAll<HTMLInputElement>('input')]
    const target = all[all.indexOf(input) + 1]
    if (target) target.focus()
    else input.blur()
  }
</script>

{#if data && store}
  <Segmented label="Pood" options={STORES} value={store} onselect={(s) => (chosen = s)} />
  <p class="progress">
    <strong>{done}/{rows.length} hinda</strong>
    <span class="muted small">Pakendi hind eurodes. Suuruse muutmiseks puuduta suurust.</span>
  </p>
  <ul class="rows">
    {#each sorted as pack (pack.id)}
      <li>
        <PriceRow {pack} ingredient={ingredients.get(pack.ingredientId)!} onnext={next}
          onsize={() => (editing = pack.id)} />
      </li>
    {/each}
  </ul>
{/if}

{#if open && openIngredient}
  <PackageSheet pack={open} ingredient={openIngredient} recipes={data?.recipes ?? []}
    only={rows.filter((p) => p.ingredientId === open.ingredientId).length === 1}
    onclose={() => (editing = null)} />
{/if}

<style>
  .progress { display: grid; margin: 8px 0 12px; }
</style>
