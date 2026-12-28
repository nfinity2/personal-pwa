<script lang="ts">
  import { formatShortDate, localDate } from '../lib/dates'
  import { db } from '../lib/db/db'
  import { live } from '../lib/db/live'
  import { parseCalendar } from '../lib/ics'
  import { importLessons, lastLessonDate } from '../lib/lessons'

  const last = live(async () => ({ date: await lastLessonDate(db) }))
  let message = $state<{ text: string; error?: boolean } | null>(null)
  let fileInput = $state<HTMLInputElement>()

  async function load(read: () => Promise<string>, unreadable: string) {
    message = null
    let text: string
    try {
      text = await read()
    } catch (err) {
      console.warn(err)
      message = { text: unreadable, error: true }
      return
    }
    const calendar = parseCalendar(text)
    if (!calendar) {
      message = { text: 'See ei ole kalendrifail (.ics).', error: true }
      return
    }
    try {
      const count = await importLessons(db, calendar.lessons, localDate())
      const skipped = calendar.skipped ? ` Korduvaid sündmusi jäi välja: ${calendar.skipped}.` : ''
      message = count
        ? { text: `Tunde lisatud: ${count}.${skipped}` }
        : { text: `Tulevasi tunde ei leitud, midagi ei muudetud.${skipped}`, error: true }
    } catch (err) {
      console.error(err)
      message = { text: 'Salvestamine ebaõnnestus. Midagi ei muudetud.', error: true }
    }
  }

  const paste = () =>
    load(() => navigator.clipboard.readText(), 'Lõikelauda ei saanud lugeda. Luba kleepimine või vali fail.')

  function choose() {
    const file = fileInput?.files?.[0]
    if (!fileInput || !file) return
    void load(() => file.text(), 'Faili ei saanud lugeda.')
    // Lets the same file be chosen again.
    fileInput.value = ''
  }
</script>

<section>
  <h2>Tunniplaan</h2>
  <p class="muted small">
    {$last?.date ? `Tunnid on olemas kuni ${formatShortDate($last.date)}.` : 'Tunde pole veel lisatud.'}
    Kopeeri Tahvli kalendri sisu või vali Tahvlist salvestatud .ics-fail. Uued tunnid asendavad samade päevade vanad.
  </p>
  <div class="actions">
    <button type="button" class="btn" onclick={paste}>Kleebi tunniplaan</button>
    <button type="button" class="btn" onclick={() => fileInput?.click()}>Vali fail</button>
  </div>
  <input bind:this={fileInput} type="file" accept=".ics,text/calendar" aria-label="Tunniplaani fail" hidden onchange={choose} />
  <p class={['small', { error: message?.error }]} role="status">{message?.text ?? ''}</p>
</section>

<style>
  section { margin-top: 32px; padding-top: 28px; border-top: 1px solid var(--line); }
  h2 { margin-bottom: 8px; }
  .actions { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 16px 0 12px; }
  .btn { padding: 0 8px; }
</style>
