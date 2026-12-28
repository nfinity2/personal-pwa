<script lang="ts">
  import { db } from '../../lib/db/db'
  import type { Unit } from '../../lib/db/schema'
  import { attempt, createIngredient, STORES, type NewIngredient } from '../../lib/recipes'
  import Segmented from '../Segmented.svelte'
  import Sheet from '../Sheet.svelte'
  import TextField from '../TextField.svelte'

  let { oncreated, onclose }: { oncreated: (id: string) => void; onclose: () => void } = $props()

  let input = $state<NewIngredient>({ name: '', unit: 'g', fresh: false, sizes: { rimi: '', coop: '' } })
  let error = $state('')
  let busy = $state(false)
  const units = (['g', 'ml', 'tk'] as Unit[]).map((u) => ({ value: u, label: u }))

  async function create(e: SubmitEvent) {
    e.preventDefault()
    if (busy) return
    busy = true
    let id = ''
    const value = $state.snapshot(input)
    error = await attempt(async () => (id = await createIngredient(db, value)))
    busy = false
    if (!error) oncreated(id)
  }
</script>

<Sheet title="Uus koostisaine" {onclose}>
  <form onsubmit={create}>
    <TextField label="Nimi" bind:value={input.name} />
    <Segmented label="Ühik" options={units} value={input.unit} onselect={(u) => (input.unit = u)} />
    <label class="check">
      Rikneb mõne päevaga
      <input type="checkbox" bind:checked={input.fresh} />
    </label>
    {#each STORES as store (store.value)}
      <label class="size">
        {store.label} pakendi suurus ({input.unit})
        <input type="text" inputmode="numeric" autocomplete="off" bind:value={input.sizes[store.value]} />
      </label>
    {/each}
    <p class="error small" role="alert">{error}</p>
    <button class="btn primary" disabled={busy}>Lisa koostisaine</button>
  </form>
</Sheet>

<style>
  form { display: grid; gap: 8px; }
  .check { display: flex; align-items: center; justify-content: space-between; min-height: 48px; }
  .check input { width: 28px; height: 28px; accent-color: var(--accent); }
  .size { display: grid; gap: 6px; }
  .size input {
    width: 100%;
    height: 48px;
    padding: 0 12px;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: 10px;
  }
</style>
