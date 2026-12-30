<script lang="ts">
  import { untrack } from 'svelte'
  import { db } from '../../lib/db/db'
  import type { Ingredient, Package, Store } from '../../lib/db/schema'
  import {
    isAlwaysHome, isWeighed, packageSize, parseReceipt, receiptRequest, saveReceipt, suggestPrices, type ReceiptItem, type ReceiptLine,
  } from '../../lib/goods'
  import { formatMoney } from '../../lib/numbers'
  import { attempt, parsePrice, parseWhole, STORES, today } from '../../lib/recipes'
  import Segmented from '../Segmented.svelte'
  import Sheet from '../Sheet.svelte'
  import { daysBetween } from '../../lib/dates'

  interface Props {
    store: Store
    ingredients: Ingredient[]
    packages: Package[]
    onclose: () => void
    onsaved: (store: Store, message: string) => void
  }
  let { store: initial, ingredients, packages, onclose, onsaved }: Props = $props()

  /** Chosen for goods that are not in the list of ingredients. */
  const NEW = 'uus'

  interface Row {
    line: ReceiptLine
    product: string
    /** An ingredient id, NEW, or empty to skip the line. */
    ingredientId: string
    size: string
    /** The size was read from the receipt or typed, so another store does not change it. */
    fixed: boolean
    price: string
    /** Typed amount for the pantry; null follows size and count. */
    stock: string | null
    use: boolean
    /** The pantry already got some today, so it may be the same purchase. */
    already: boolean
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
  /** Unknown goods are counted in pieces, unless they were weighed. */
  const newUnit = (line: ReceiptLine) => (isWeighed(line) ? 'g' : 'tk')
  const unit = (row: Row) =>
    row.ingredientId === NEW ? newUnit(row.line) : (goods.find((i) => i.id === row.ingredientId)?.unit ?? 'tk')
  /** Weighed goods that the pantry counts in pieces: only the user knows how many there were. */
  const askPieces = (row: Row) => row.ingredientId !== NEW && row.ingredientId !== '' && unit(row) === 'tk' && isWeighed(row.line)
  const stockOf = (row: Row) =>
    row.stock ?? String(Math.round((parseWhole(row.size) ?? 0) * row.line.count) || '')
  let toPantry = $state(true)
  let stockedToday = $state.raw<ReadonlySet<string>>(new Set())
  // Without the pantry there is nothing to do with goods the app does not know.
  const used = (row: Row) => row.use && (toPantry || row.ingredientId !== NEW)
  const chosen = $derived(rows?.filter(used).length ?? 0)

  function changeStore(next: Store) {
    store = next
    for (const row of rows ?? []) {
      const ingredient = goods.find((i) => i.id === row.ingredientId)
      if (ingredient && !row.fixed) row.size = String(packageSize(row.line, ingredient, packages, store).size ?? '')
    }
  }

  /** Fills in what depends on the chosen ingredient. */
  function choose(row: Row, id: string) {
    const ingredient = goods.find((i) => i.id === id)
    row.ingredientId = id
    row.use = id !== ''
    if (id === NEW) row.size = newUnit(row.line) === 'tk' ? '1' : String(row.line.size!.amount)
    else if (ingredient) {
      const { size, read } = packageSize(row.line, ingredient, packages, store)
      row.size = String(size ?? '')
      row.fixed = read
    }
    row.already = stockedToday.has(id)
    row.stock = row.already ? '' : null
  }

  async function read(source: string) {
    text = source
    const receipt = parseReceipt(source)
    if (!receipt.lines.length) {
      message = 'Hindu ei leidnud. Kopeeri tekst nii, et kauba nimi ja hind on ühel real.'
      return
    }
    message = ''
    if (receipt.store) store = receipt.store
    stockedToday = new Set(
      (await db.pantry.toArray()).filter((p) => daysBetween(p.updated, $today) <= 1).map((p) => p.ingredientId),
    )
    rows = suggestPrices(receipt.lines, ingredients, packages, store).map((s) => {
      const row: Row = {
        line: s, product: s.product, ingredientId: '', size: '', price: formatMoney(s.cents / 100), stock: null, use: false,
        already: false, fixed: false,
      }
      const known = s.ingredientId !== null || isAlwaysHome(s.product, ingredients)
      choose(row, s.ingredientId ?? (known ? '' : NEW))
      row.use = s.ingredientId ? s.sure : !known && s.listed
      return row
    })
  }

  async function paste() {
    try {
      await read(await navigator.clipboard.readText())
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
    const items: ReceiptItem[] = []
    for (const row of rows!.filter(used)) {
      const pieces = askPieces(row) ? parseWhole(row.stock ?? '') : null
      if (askPieces(row) && !pieces) {
        message = `${row.product}: kirjuta, mitu tükki ostsid.`
        return
      }
      const price = parsePrice(row.price)
      const typed = toPantry ? stockOf(row).trim() : ''
      const stock = typed ? parseWhole(typed) : 0
      const size = pieces ? 1 : parseWhole(row.size)
      const total = (price ?? 0) * row.line.count
      const cents = price && pieces ? Math.max(1, Math.round(total / pieces)) : price
      if (!row.ingredientId || !size || !cents) {
        message = `${row.product}: vali aine ning sisesta suurus ja hind.`
        return
      }
      if (stock === null) {
        message = `${row.product}: kappi minev kogus peab olema täisarv.`
        return
      }
      items.push({
        ingredientId: row.ingredientId === NEW ? null : row.ingredientId, name: row.product, unit: unit(row), size, cents, stock,
        paid: pieces || row.stock === null ? total : (cents * (stock ?? 0)) / size,
      })
    }
    busy = true
    message = await attempt(async () => {
      const done = await saveReceipt(db, store, items, $today)
      onsaved(store, `Salvestatud hindu: ${done.prices}. ${done.stocked ? `Kappi pandud: ${done.stocked}.` : ''}`)
    })
    busy = false
  }
</script>

<Sheet title="Loe tšekk sisse" {onclose}>
  {#if rows}
    <Segmented label="Pood" options={STORES} value={store} onselect={changeStore} />
    <label class="use">
      <input type="checkbox" bind:checked={toPantry} />
      <span>Pane ostud kappi</span>
    </label>
    <p class="muted small note">
      Salvestatakse ainult linnukesega read. Hind on ühe pakendi oma.
      {#if toPantry}Kappi pandu kaob ostunimekirjast ja summa läheb kulutustesse.{/if}
    </p>
    <ul class="rows">
      {#each rows as row, i (i)}
        <li>
          <label class="use">
            <input type="checkbox" bind:checked={row.use} />
            <span>{row.product}</span>
          </label>
          <select class="box" aria-label="Aine: {row.product}" value={row.ingredientId}
            onchange={(e) => choose(row, e.currentTarget.value)}>
            <option value="">Jäta vahele</option>
            {#if toPantry}<option value={NEW}>Uus asi, ainult kappi</option>{/if}
            {#each goods as g (g.id)}<option value={g.id}>{g.name}</option>{/each}
          </select>
          {#if row.ingredientId}
            <div class="numbers">
              {#if row.ingredientId !== NEW && !askPieces(row)}
                <label>
                  Pakend
                  <span><input class="box num" type="text" inputmode="numeric" autocomplete="off" aria-label="Suurus: {row.product}" bind:value={row.size}
                    oninput={() => (row.fixed = true)} /> {unit(row)}</span>
                </label>
              {/if}
              <label>
                {askPieces(row) ? 'Kilohind' : 'Hind'}
                <span><input class="box num" type="text" inputmode="decimal" autocomplete="off" aria-label="Hind: {row.product}" bind:value={row.price} /> €</span>
              </label>
              {#if toPantry || askPieces(row)}
                <label>
                  {askPieces(row) ? 'Mitu tükki' : 'Kappi'}
                  <span><input class="box num" type="text" inputmode="numeric" autocomplete="off" aria-label="Kappi: {row.product}"
                    value={stockOf(row)} oninput={(e) => {
                      row.stock = e.currentTarget.value
                      if (askPieces(row)) row.use = row.stock !== ''
                    }} /> {unit(row)}</span>
                </label>
              {/if}
            </div>
            {#if toPantry && row.already}
              <p class="small note">Seda lisati kappi hiljuti. Kirjuta kogus ainult siis, kui see on uus ost.</p>
            {/if}
          {/if}
        </li>
      {/each}
    </ul>
    <p class="error small" role="alert">{message}</p>
    <div class="stack">
      <button type="button" class="btn primary" disabled={busy || !chosen} onclick={save}>Salvesta ({chosen})</button>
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
      <button type="button" class="btn" disabled={!text.trim()} onclick={() => read(text)}>Loe tekst</button>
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
  .numbers { display: grid; grid-template-columns: repeat(auto-fit, minmax(84px, 1fr)); gap: 10px; }
  .numbers label { display: grid; gap: 4px; color: var(--muted); font-size: 15px; }
  .numbers label > span { display: flex; align-items: center; gap: 5px; }
  .numbers input { flex: 1; min-width: 0; padding: 0 8px; font-size: 17px; color: var(--text); }
  .stack { display: grid; gap: 10px; margin-top: 12px; }
  summary { display: flex; align-items: center; min-height: 48px; color: var(--accent); font-weight: 600; cursor: pointer; }
  textarea.box { height: auto; padding: 12px; margin-bottom: 10px; resize: vertical; }
</style>
