<script lang="ts">
  import { db } from '../../lib/db/db'
  import type { Ingredient, Meal } from '../../lib/db/schema'
  import {
    matchIngredients, parseRecipe, recipeRequest, saveImported, type ImportDraft, type ImportRow,
  } from '../../lib/importRecipe'
  import { InputError } from '../../lib/inputError'
  import { MEALS } from '../../lib/meals'
  import { attempt } from '../../lib/recipes'
  import { copyText, shareText } from '../../lib/share'
  import Sheet from '../Sheet.svelte'
  import TextField from '../TextField.svelte'

  interface Props {
    ingredients: Ingredient[]
    onclose: () => void
    onsaved: (recipe: { id: string; name: string; meal: Meal; unpriced: string[] }) => void
  }
  let { ingredients, onclose, onsaved }: Props = $props()

  let source = $state('')
  let photo = $state.raw<File | null>(null)
  let text = $state('')
  let draft = $state<ImportDraft | null>(null)
  let message = $state('')
  let busy = $state(false)

  const COPIED = 'Juhis kopeeritud. Kleebi see AI-rakendusse.'
  const SENT = 'Kui vastus on käes, kopeeri see ja vajuta „Kleebi vastus“.'
  const COPY_FAILED = 'Kopeerida ei saanud. Proovi uuesti.'

  const sorted = $derived([...ingredients].sort((a, b) => a.name.localeCompare(b.name, 'et')))
  const byId = $derived(new Map(ingredients.map((i) => [i.id, i])))
  const request = $derived(recipeRequest(ingredients, source))

  const canSend = (file: File) => navigator.canShare?.({ files: [file], text: request }) ?? false

  function pick(e: Event & { currentTarget: HTMLInputElement }) {
    photo = e.currentTarget.files?.[0] ?? null
    message = photo && !canSend(photo) ? 'Pilti ei saa siit jagada. Kopeeri juhis ja lisa pilt AI-rakenduses ise.' : ''
  }

  async function send() {
    message = ''
    if (!photo) {
      const result = await shareText(request)
      message = { shared: SENT, copied: COPIED, cancelled: '', failed: COPY_FAILED }[result]
      return
    }
    try {
      await navigator.share({ files: [photo], text: request })
      message = SENT
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError'))
        message = 'Jagamine ebaõnnestus. Kopeeri juhis ja lisa pilt AI-rakenduses ise.'
    }
  }

  async function copyRequest() {
    message = (await copyText(request)) === 'copied' ? COPIED : COPY_FAILED
  }

  function read(answer: string) {
    text = answer
    message = ''
    try {
      const recipe = parseRecipe(answer)
      const field = (n: number | null) => (n === null ? '' : String(n))
      draft = {
        name: recipe.name, meal: recipe.meal, steps: recipe.steps.join('\n'),
        kcal: field(recipe.kcal), protein: field(recipe.protein), minutes: field(recipe.minutes),
        rows: matchIngredients(recipe.ingredients, ingredients),
      }
    } catch (err) {
      if (!(err instanceof InputError)) throw err
      message = err.message
    }
  }

  async function paste() {
    let answer: string
    try {
      answer = await navigator.clipboard.readText()
    } catch (err) {
      console.warn(err)
      message = 'Lõikelauda ei saanud lugeda. Kleebi tekst allolevasse kasti.'
      return
    }
    read(answer)
  }

  function choose(row: ImportRow, id: string) {
    const ingredient = byId.get(id)
    const unit = ingredient?.unit ?? row.unit
    if (ingredient?.always) row.amount = '1'
    // The number was meant for another unit or for a pinch of salt.
    else if (unit !== row.unit || byId.get(row.ingredientId ?? '')?.always) row.amount = ''
    row.unit = unit
    row.ingredientId = ingredient?.id ?? null
  }

  async function save(e: SubmitEvent) {
    e.preventDefault()
    if (!draft || busy) return
    busy = true
    const value = $state.snapshot(draft)
    message = await attempt(async () => {
      const saved = await saveImported(db, value)
      onsaved({ ...saved, name: value.name.trim(), meal: value.meal })
    })
    busy = false
  }

  /** On a phone the line may be below the edge of the sheet. */
  function reveal(line: HTMLElement) {
    if (message) line.scrollIntoView({ block: 'center' })
  }

  const numbers = [
    { key: 'minutes', label: 'Aeg (min)' },
    { key: 'kcal', label: 'Kalorid (kcal)' },
    { key: 'protein', label: 'Valk (g)' },
  ] as const
</script>

<Sheet title={draft ? 'Kontrolli retsepti' : 'Too retsept'} {onclose}>
  {#if draft}
    <form onsubmit={save} oninput={() => (message = '')} novalidate>
      <TextField label="Nimi" bind:value={draft.name} />
      <div class="number">
        <label for="import-meal">Toidukord</label>
        <select id="import-meal" class="box" bind:value={draft.meal}>
          {#each MEALS as m (m.value)}<option value={m.value}>{m.label}</option>{/each}
        </select>
      </div>
      {#each numbers as field (field.key)}
        <div class="number">
          <label for="import-{field.key}">{field.label}</label>
          <input id="import-{field.key}" class="box num" type="text" inputmode="numeric" autocomplete="off"
            bind:value={draft[field.key]} />
        </div>
      {/each}

      <h3>Koostisained ühele portsjonile</h3>
      <ul class="rows">
        {#each draft.rows as row, index (row)}
          <li>
            <div class="head">
              <span>{row.name}</span>
              <button type="button" class="remove" aria-label="Eemalda {row.name}"
                onclick={() => draft?.rows.splice(index, 1)}>×</button>
            </div>
            <div class="match">
              <select class="box" aria-label="Aine: {row.name}" value={row.ingredientId ?? ''}
                onchange={(e) => choose(row, e.currentTarget.value)}>
                <option value="">Uus aine</option>
                {#each sorted as i (i.id)}<option value={i.id}>{i.name}</option>{/each}
              </select>
              {#if byId.get(row.ingredientId ?? '')?.always}
                <span class="muted small home">alati olemas</span>
              {:else}
                <input class="box num" type="text" inputmode="numeric" autocomplete="off"
                  aria-label="{row.name}, kogus ({row.unit})" bind:value={row.amount} />
                <span class="muted">{row.unit}</span>
              {/if}
            </div>
            {#if row.said}<p class="small">Retseptis {row.said}. Kirjuta kogus ühikus {row.unit}.</p>{/if}
          </li>
        {/each}
      </ul>
      {#if draft.rows.some((r) => r.ingredientId === null)}
        <p class="muted small">Uutel ainetel hinda pole. Selle saad lisada Hinnad lehel.</p>
      {/if}

      <TextField label="Valmistamine (iga samm eraldi real)" multiline bind:value={draft.steps} />

      <p class="error small" role="alert">{message}</p>
      <button class="btn primary" disabled={busy}>Salvesta retsept</button>
      <button type="button" class="btn" onclick={() => { draft = null; message = '' }}>Tagasi</button>
    </form>
  {:else}
    <ol>
      <li>
        <label for="import-source">Kleebi retsepti link või tekst. Võid valida ka ekraanipildi.</label>
        <textarea id="import-source" class="box" rows="2" autocapitalize="off" bind:value={source}></textarea>
        <label class="btn file">
          {photo ? 'Vali teine pilt' : 'Vali pilt'}
          <input type="file" accept="image/*" onchange={pick} />
        </label>
        {#if photo}<p class="small name">{photo.name}</p>{/if}
        <p class="muted small">AI ei saa TikToki videot alati avada. Siis aitab ekraanipilt või video kirjelduse tekst.</p>
      </li>
      <li>
        <span>Saada see koos juhisega oma AI-rakendusse, näiteks Claude'i.</span>
        <button type="button" class="btn primary" disabled={photo ? !canSend(photo) : !source.trim()} onclick={send}>Saada AI-le</button>
        <button type="button" class="link" onclick={copyRequest}>Kopeeri ainult juhis</button>
      </li>
      <li>
        <span>Kopeeri vastus ja tule siia tagasi.</span>
        <button type="button" class="btn" onclick={paste}>Kleebi vastus</button>
      </li>
    </ol>
    <p class="small" role="status" {@attach reveal}>{message}</p>
    <details>
      <summary>Kleebi vastus ise</summary>
      <textarea class="box" rows="6" aria-label="AI vastus" bind:value={text}></textarea>
      <button type="button" class="btn" disabled={!text.trim()} onclick={() => read(text)}>Loe tekst</button>
    </details>
  {/if}
</Sheet>

<style>
  ol { display: grid; gap: 20px; margin: 10px 0 14px; padding-left: 22px; }
  ol li > span, ol li > label:first-child { display: block; margin-bottom: 10px; }
  ol .btn { width: 100%; margin-bottom: 8px; }
  .file { display: grid; place-items: center; position: relative; cursor: pointer; }
  .file input { position: absolute; inset: 0; opacity: 0; font-size: 16px; cursor: pointer; }
  .file:focus-within { outline: 2px solid var(--accent); outline-offset: 2px; }
  .name { margin-bottom: 8px; overflow-wrap: anywhere; }
  summary { display: flex; align-items: center; min-height: 48px; color: var(--accent); font-weight: 600; cursor: pointer; }
  textarea.box { height: auto; padding: 12px; margin-bottom: 10px; resize: vertical; }
  form { display: grid; gap: 8px; }
  h3 { font-size: 17px; margin-top: 12px; }
  .number { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
  .number input { width: 112px; }
  .number select { width: 160px; }
  .rows li { padding: 8px 0 12px; }
  .head { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-weight: 600; }
  .head span { min-width: 0; overflow-wrap: anywhere; }
  .remove { flex: none; width: 48px; height: 48px; font-size: 26px; color: var(--muted); }
  .match { display: grid; grid-template-columns: minmax(0, 1fr) 76px 22px; align-items: center; gap: 8px; }
  .home { grid-column: 2 / -1; }
  .rows p { margin-top: 6px; }
</style>
