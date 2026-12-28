<script lang="ts">
  import { untrack } from 'svelte'
  import { db } from '../../lib/db/db'
  import type { Ingredient, Package, Store } from '../../lib/db/schema'
  import { parseReceipt, receiptRequest, saveReceiptPrices, suggestPrices, type ConfirmedPrice } from '../../lib/goods'
  import { formatMoney } from '../../lib/numbers'
  import { attempt, parsePrice, parseWhole, STORES } from '../../lib/recipes'
  import Segmented from '../Segmented.svelte'
  import Sheet from '../Sheet.svelte'

  interface Props {
    store: Store
    ingredients: Ingredient[]
    packages: Package[]
    onclose: () => void
    onsaved: (store: Store, count: number) => void
  }
  let { store: initial, ingredients, packages, onclose, onsaved }: Props = $props()

  interface Row {
    product: string
    ingredientId: string
    size: string
    price: string
    use: boolean
  }

  let store = $state<Store>(untrack(() => initial))
  let text = $state('')
  let rows = $state<Row[] | null>(null)
  let message = $state('')
  let photo = $state.raw<File | null>(null)
  let busy = $state(false)

  const goods = $derived(
    ingredients.filter((i) => !i.always).sort((a, b) => a.name.localeCompare(b.name, 'et')),
  )
  const request = $derived(receiptRequest(goods))
  const unit = (id: string) => goods.find((i) => i.id === id)?.unit ?? ''
  const chosen = $derived(rows?.filter((r) => r.use).length ?? 0)

  function read(source: string) {
    text = source
    const receipt = parseReceipt(source)
    if (!receipt.lines.length) {
      message = 'Hindu ei leidnud. Kopeeri tekst nii, et kauba nimi ja hind on ühel real.'
      return
    }
    message = ''
    if (receipt.store) store = receipt.store
    rows = suggestPrices(receipt.lines, ingredients, packages, store).map((s) => ({
      product: s.product,
      ingredientId: s.ingredientId ?? '',
      size: s.packageSize === null ? '' : String(s.packageSize),
      price: formatMoney(s.cents / 100),
      use: s.sure,
    }))
  }

  async function paste() {
    try {
      read(await navigator.clipboard.readText())
    } catch (err) {
      console.warn(err)
      message = 'Lõikelauda ei saanud lugeda. Kleebi tekst allolevasse kasti.'
    }
  }

  async function copyRequest() {
    try {
      await navigator.clipboard.writeText(request)
      message = 'Juhis kopeeritud. Kleebi see AI-rakendusse koos tšeki pildiga.'
    } catch (err) {
      console.warn(err)
      message = 'Kopeerida ei saanud. Proovi uuesti.'
    }
  }

  const canSend = (file: File) => navigator.canShare?.({ files: [file], text: request }) ?? false

  function pick(e: Event & { currentTarget: HTMLInputElement }) {
    photo = e.currentTarget.files?.[0] ?? null
    message = photo && !canSend(photo) ? 'Pilti ei saa siit jagada. Kopeeri juhis ja lisa pilt AI-rakenduses ise.' : ''
  }

  async function send() {
    if (!photo) return
    message = ''
    try {
      await navigator.share({ files: [photo], text: request })
      message = 'Kui vastus on käes, kopeeri see ja vajuta „Kleebi vastus“.'
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) message = 'Jagamine ebaõnnestus. Kopeeri juhis ja lisa pilt AI-rakenduses ise.'
    }
  }

  async function save() {
    const prices: ConfirmedPrice[] = []
    for (const row of rows!.filter((r) => r.use)) {
      const size = parseWhole(row.size)
      const cents = parsePrice(row.price)
      if (!row.ingredientId || !size || !cents) {
        message = `${row.product}: vali aine ning sisesta suurus ja hind.`
        return
      }
      prices.push({ ingredientId: row.ingredientId, size, cents })
    }
    busy = true
    message = await attempt(() => saveReceiptPrices(db, store, prices))
    busy = false
    if (!message) onsaved(store, prices.length)
  }
</script>

<Sheet title="Hinnad tšekilt" {onclose}>
  {#if rows}
    <Segmented label="Pood" options={STORES} value={store} onselect={(s) => (store = s)} />
    <p class="muted small note">Salvestatakse ainult linnukesega read. Kontrolli, et hind on ühe pakendi oma.</p>
    <ul class="rows">
      {#each rows as row, i (i)}
        <li>
          <label class="use">
            <input type="checkbox" bind:checked={row.use} />
            <span>{row.product}</span>
          </label>
          <select class="box" aria-label="Aine: {row.product}" bind:value={row.ingredientId}
            onchange={() => (row.use = row.ingredientId !== '')}>
            <option value="">Jäta vahele</option>
            {#each goods as g (g.id)}<option value={g.id}>{g.name}</option>{/each}
          </select>
          {#if row.ingredientId}
            <div class="numbers">
              <input class="box num" type="text" inputmode="numeric" autocomplete="off" aria-label="Suurus: {row.product}" bind:value={row.size} />
              <span class="muted">{unit(row.ingredientId)}</span>
              <input class="box num" type="text" inputmode="decimal" autocomplete="off" aria-label="Hind: {row.product}" bind:value={row.price} />
              <span class="muted">€</span>
            </div>
          {/if}
        </li>
      {/each}
    </ul>
    <p class="error small" role="alert">{message}</p>
    <div class="stack">
      <button type="button" class="btn primary" disabled={busy || !chosen} onclick={save}>Salvesta hinnad ({chosen})</button>
      <button type="button" class="btn" onclick={() => { rows = null; message = '' }}>Tagasi</button>
    </div>
  {:else}
    <ol>
      <li>
        <span>Pildista tšekk ja saada see oma AI-rakendusse, näiteks Claude'i.</span>
        <label class="btn file">
          {photo ? 'Vali teine pilt' : 'Vali tšeki pilt'}
          <input type="file" accept="image/*" onchange={pick} />
        </label>
        {#if photo && canSend(photo)}
          <button type="button" class="btn primary" onclick={send}>Saada AI-le</button>
        {/if}
        <button type="button" class="link" onclick={copyRequest}>Kopeeri ainult juhis</button>
      </li>
      <li>
        <span>Kopeeri vastus ja tule siia tagasi.</span>
        <button type="button" class="btn" onclick={paste}>Kleebi vastus</button>
      </li>
    </ol>
    <p class="small" role="status">{message}</p>
    <details>
      <summary>Kleebi tekst ise</summary>
      <textarea class="box" rows="6" aria-label="Tšeki tekst" bind:value={text}></textarea>
      <button type="button" class="btn" disabled={!text.trim()} onclick={() => read(text)}>Loe hinnad</button>
    </details>
  {/if}
</Sheet>

<style>
  .note { margin: 10px 0; }
  ol { display: grid; gap: 20px; margin: 10px 0 14px; padding-left: 22px; }
  ol li > span { display: block; margin-bottom: 10px; }
  ol .btn { width: 100%; margin-bottom: 8px; }
  .file { display: grid; place-items: center; position: relative; cursor: pointer; }
  .file input { position: absolute; inset: 0; opacity: 0; font-size: 16px; cursor: pointer; }
  .file:focus-within { outline: 2px solid var(--accent); outline-offset: 2px; }
  .rows li { display: grid; gap: 8px; padding: 10px 0; }
  .use { display: flex; align-items: center; gap: 12px; min-height: 48px; font-weight: 600; overflow-wrap: anywhere; }
  .use input { flex: none; width: 28px; height: 28px; accent-color: var(--accent); }
  .numbers { display: grid; grid-template-columns: 1fr auto 1fr auto; align-items: center; gap: 8px; }
  .stack { display: grid; gap: 10px; margin-top: 12px; }
  summary { display: flex; align-items: center; min-height: 48px; color: var(--accent); font-weight: 600; cursor: pointer; }
  textarea.box { height: auto; padding: 12px; margin-bottom: 10px; resize: vertical; }
</style>
