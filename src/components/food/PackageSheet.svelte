<script lang="ts">
  import { untrack } from 'svelte'
  import { db } from '../../lib/db/db'
  import type { Ingredient, Package, Recipe } from '../../lib/db/schema'
  import {
    addPackage, attempt, deleteBlocker, deleteIngredient, removePackage, setPackageSize, storeName,
  } from '../../lib/recipes'
  import Sheet from '../Sheet.svelte'

  interface Props {
    pack: Package
    ingredient: Ingredient
    recipes: Recipe[]
    /** This is the store's only package of the ingredient. */
    only: boolean
    onclose: () => void
  }
  let { pack, ingredient, recipes, only, onclose }: Props = $props()

  let size = $state(untrack(() => String(pack.size)))
  let added = $state('')
  let error = $state('')
  let confirming = $state(false)
  const blocker = $derived(deleteBlocker(ingredient.id, recipes))

  async function run(write: () => Promise<unknown>) {
    error = await attempt(write)
    if (!error) onclose()
  }
</script>

<Sheet title="{ingredient.name}, {storeName(pack.store)}" {onclose}>
  <form onsubmit={(e) => { e.preventDefault(); void run(() => setPackageSize(db, pack.id, size)) }}>
    <label for="pack-size">Pakendi suurus ({ingredient.unit})</label>
    <input id="pack-size" type="text" inputmode="numeric" autocomplete="off" bind:value={size} />
    <button class="btn primary">Salvesta suurus</button>
    <p class="muted small">Suuruse muutmisel hind kustutatakse, sest see käis vana pakendi kohta.</p>
  </form>

  <form onsubmit={(e) => { e.preventDefault(); void run(() => addPackage(db, ingredient.id, pack.store, added)) }}>
    <label for="pack-new">Teine pakendi suurus ({ingredient.unit})</label>
    <input id="pack-new" type="text" inputmode="numeric" autocomplete="off" bind:value={added} />
    <button class="btn">Lisa pakend</button>
  </form>
  <p class="error small" role="status">{error}</p>

  {#if !only}
    <button type="button" class="btn" onclick={() => run(() => removePackage(db, pack.id))}>
      Eemalda see pakend
    </button>
  {/if}

  {#if blocker}
    <p class="muted small">{blocker}</p>
  {:else if confirming}
    <p>Kustutada {ingredient.name} koos mõlema poe pakendite ja kapiseisuga?</p>
    <button type="button" class="btn danger" onclick={() => run(() => deleteIngredient(db, ingredient.id))}>
      Kustuta
    </button>
    <button type="button" class="btn" onclick={() => (confirming = false)}>Loobu</button>
  {:else}
    <button type="button" class="btn danger" onclick={() => (confirming = true)}>Kustuta koostisaine</button>
  {/if}
</Sheet>

<style>
  form { display: grid; gap: 8px; margin: 8px 0 24px; }
  .btn { margin-top: 8px; }
  .danger { color: var(--danger); }
  p { margin-top: 8px; }
  input {
    width: 100%;
    height: 48px;
    padding: 0 12px;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: 10px;
  }
</style>
