<script lang="ts">
  import { SvelteMap } from 'svelte/reactivity'
  import ReceiptSheet from '../components/food/ReceiptSheet.svelte'
  import { db } from '../lib/db/db'
  import { live } from '../lib/db/live'
  import type { ShoppingItem } from '../lib/db/schema'
  import { getSettings } from '../lib/db/settings'
  import { finishShopping } from '../lib/food'
  import { addOwnItem, removeItem } from '../lib/goods'
  import { formatCents } from '../lib/numbers'
  import { attempt, setChecked } from '../lib/recipes'
  import { isTypical } from '../lib/typicalPrices'

  const query = live(async () => ({
    items: await db.shopping.toArray(),
    ingredients: await db.ingredients.toArray(),
    packages: await db.packages.toArray(),
    store: (await getSettings(db)).store,
  }))
  const data = $derived($query)

  const items = $derived(
    [...(data?.items ?? [])].sort(
      (a, b) => Number(a.source === 'manual') - Number(b.source === 'manual') || a.order - b.order,
    ),
  )
  const units = $derived(new Map(data?.ingredients.map((i) => [i.id, i.unit])))

  // A toggled row stays where it is for a moment, so that the list does not move under the finger.
  const held = new SvelteMap<string, boolean>()
  const timers = new Map<string, number>()
  const inBasket = (i: ShoppingItem) => held.get(i.id) ?? i.checked
  const sections = $derived([
    { title: 'Osta', list: items.filter((i) => !inBasket(i)) },
    { title: 'Korvis', list: items.filter(inBasket) },
  ])

  const sum = (list: ShoppingItem[]) => list.reduce((s, i) => s + (i.priceCents ?? 0) * i.count, 0)
  const unpriced = $derived(items.filter((i) => i.priceCents === null).length)
  const approximate = $derived(items.some(isTypical))
  const ticked = $derived(items.filter((i) => i.checked))

  let name = $state('')
  let price = $state('')
  let toPantry = $state(true)
  let error = $state('')
  let receiptOpen = $state(false)
  let receiptSaved = $state('')
  let formError = $state('')
  let busy = $state(false)
  let nameInput = $state<HTMLInputElement>()

  async function toggle(item: ShoppingItem, checked: boolean) {
    if (!held.has(item.id)) held.set(item.id, item.checked)
    clearTimeout(timers.get(item.id))
    timers.set(item.id, window.setTimeout(() => held.delete(item.id), 700))
    error = await attempt(() => setChecked(db, item.id, checked))
  }

  async function remove(id: string) {
    error = await attempt(() => removeItem(db, id))
  }

  async function add(e: SubmitEvent) {
    e.preventDefault()
    formError = await attempt(() => addOwnItem(db, name, price, toPantry))
    if (formError) return
    name = ''
    price = ''
    nameInput?.focus()
  }

  async function finish() {
    busy = true
    error = await attempt(() => finishShopping(db))
    busy = false
  }
</script>

{#snippet receipt()}
  <button type="button" class={['btn receipt', { primary: !items.length }]}
    onclick={() => { receiptSaved = ''; receiptOpen = true }}>Loe tšekk sisse</button>
  <p class="small" role="status">{receiptSaved}</p>
{/snippet}

<h1>Pood</h1>

{#if data}
  {#if items.length}
    <p class="summary">
      <strong>Kokku {approximate ? 'umbes ' : ''}{formatCents(sum(items))}</strong>
      <span class="muted">korvis {ticked.length}/{items.length}, {formatCents(sum(ticked))}</span>
    </p>
    {#if approximate}
      <p class="muted small approx">≈ on ligikaudne hind. Pärast poodi loe tšekk sisse, siis saad päris hinnad.</p>
    {/if}
    {#if unpriced}
      <p class="small note">{unpriced} kaubal pole hinda, seega summa pole täielik.</p>
    {/if}
  {:else}
    <p class="empty">Käisid poes? Loe tšekk sisse: hinnad, kapp ja kulutused täituvad korraga.</p>
    {@render receipt()}
    <p class="muted">Ostunimekiri on tühi. See tekib menüüst või lisa kaup ise.</p>
    <a class="link" href="#/toit">Koosta menüü</a>
  {/if}

  {#each sections as section (section.title)}
    {#if section.list.length}
      <h2>{section.title}</h2>
      <ul>
        {#each section.list as item (item.id)}
          <li>
            <label class={{ done: item.checked }}>
              <input type="checkbox" checked={item.checked} onchange={(e) => toggle(item, e.currentTarget.checked)} />
              <span class="what">
                <span class="name">{item.name}</span>
                {#if item.size && item.size * item.count > 1}
                  <span class="muted small">{item.count} × {item.size} {units.get(item.ingredientId ?? '') ?? ''}</span>
                {/if}
              </span>
              <span class={['price', { muted: item.priceCents === null }]}>
                {item.priceCents === null ? 'hinnata' : (isTypical(item) ? '≈ ' : '') + formatCents(item.priceCents * item.count)}
              </span>
            </label>
            {#if item.source === 'manual'}
              <button type="button" class="remove" aria-label="Eemalda {item.name}" onclick={() => remove(item.id)}>×</button>
            {/if}
          </li>
        {/each}
      </ul>
    {/if}
  {/each}

  <p class="error" role="alert">{error}</p>

  {#if items.length}
    <button type="button" class="btn primary" disabled={busy || !ticked.length} onclick={finish}>Ostud tehtud</button>
    <p class="muted small hint">Linnukesega toidud lähevad kappi, summa kulutustesse ja read kaovad nimekirjast.</p>
  {/if}

  {#if items.length}{@render receipt()}{/if}

  <form onsubmit={add}>
    <h2>Lisa ise</h2>
    <label for="item-name">Kaup</label>
    <input id="item-name" bind:this={nameInput} bind:value={name} type="text" autocomplete="off" enterkeyhint="done" />
    <label for="item-price">Hind (€), kui tead</label>
    <input id="item-price" bind:value={price} type="text" inputmode="decimal" autocomplete="off" />
    <label class="pantry"><input type="checkbox" bind:checked={toPantry} /> Toit: pane pärast ostu kappi</label>
    <button class="btn">Lisa nimekirja</button>
    <p class="error small" role="status">{formError}</p>
  </form>

  <a class="link" href="#/pood/kulutused">Vaata kulutusi</a>

  {#if receiptOpen}
    <!-- The shared field styles belong to this class. -->
    <div class="food">
      <ReceiptSheet store={data.store} ingredients={data.ingredients} packages={data.packages}
        onclose={() => (receiptOpen = false)}
        onsaved={(_, message) => { receiptSaved = message; receiptOpen = false }} />
    </div>
  {/if}
{/if}

<style>
  .summary { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; gap: 4px 12px; margin-top: 14px; }
  strong { font: 600 34px/1.1 var(--display); }
  .note { margin-top: 4px; color: var(--accent); }
  .empty { margin-top: 14px; }
  .link { display: inline-flex; align-items: center; min-height: 48px; color: var(--accent); font-weight: 600; text-decoration: none; }
  h2 { margin: 20px 0 6px; }
  ul { list-style: none; padding: 0 4px 0 16px; background: var(--surface); border-radius: 20px; }
  li { display: flex; align-items: center; }
  li + li { border-top: 1px solid var(--line); }
  li label { padding-right: 12px; }
  li label { flex: 1; min-width: 0; display: flex; align-items: center; gap: 12px; min-height: 64px; padding-block: 8px; cursor: pointer; }
  [type='checkbox'] { flex: none; width: 30px; height: 30px; accent-color: var(--accent); }
  .what { flex: 1; min-width: 0; display: grid; overflow-wrap: anywhere; }
  .name { font-weight: 600; }
  .price { white-space: nowrap; }
  .done .name, .done .price { color: var(--muted); }
  .done .name { text-decoration: line-through; }
  .remove { flex: none; width: 48px; height: 48px; font-size: 26px; color: var(--muted); }
  .btn.primary { margin-top: 16px; }
  .approx { margin-top: 8px; }
  .hint { margin-top: 8px; }
  .btn.receipt { margin: 16px 0 8px; }
  form { display: grid; gap: 8px; margin-top: 24px; padding: 20px; background: var(--surface); border-radius: 20px; }
  form h2 { margin-top: 0; }
  .pantry { display: flex; align-items: center; gap: 12px; min-height: 48px; }
  form input:not([type='checkbox']) {
    width: 100%;
    height: 48px;
    padding: 0 12px;
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: 10px;
    scroll-margin-bottom: 180px;
  }
</style>
