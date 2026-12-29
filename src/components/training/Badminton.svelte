<script lang="ts">
  import { formatShortDate, formatWeekday } from '../../lib/dates'
  import { db } from '../../lib/db/db'
  import { live } from '../../lib/db/live'
  import type { BadmintonLog } from '../../lib/db/schema'
  import { addBadminton, deleteBadminton, parseMinutes, restoreBadminton } from '../../lib/training'

  let { today }: { today: string } = $props()

  const recent = live(() => db.badminton.orderBy('date').reverse().limit(8).toArray())

  // Null follows today, so the default stays right across midnight.
  let picked = $state<string | null>(null)
  const date = $derived(picked ?? today)
  const options = ['60', '90', '120']
  let minutes = $state('90')
  let own = $state(false)
  let status = $state<{ text: string; error?: boolean } | null>(null)
  let removed = $state.raw<BadmintonLog | null>(null)
  let busy = $state(false)

  async function write(action: () => Promise<void>, failure: string): Promise<boolean> {
    if (busy) return false
    busy = true
    status = null
    try {
      await action()
      return true
    } catch (err) {
      console.error(err)
      status = { text: failure, error: true }
      return false
    } finally {
      busy = false
    }
  }

  async function add() {
    const value = parseMinutes(minutes)
    if (value === null) {
      status = { text: 'Sisesta aeg, näiteks 75 või 1:15 (kuni 10 tundi).', error: true }
      return
    }
    if (!/^\d{4}-\d\d-\d\d$/.test(date)) {
      status = { text: 'Vali kuupäev.', error: true }
      return
    }
    removed = null
    const added = date
    if (await write(() => addBadminton(db, added, value), 'Salvestamine ebaõnnestus. Proovi uuesti.')) {
      status = { text: `Lisatud: ${formatShortDate(added)}, ${value} min.` }
      picked = null
    }
  }

  async function remove(row: BadmintonLog) {
    if (await write(() => deleteBadminton(db, row.id), 'Kustutamine ebaõnnestus. Proovi uuesti.')) removed = row
  }

  async function undo() {
    const row = removed
    if (row && (await write(() => restoreBadminton(db, row), 'Taastamine ebaõnnestus. Proovi uuesti.'))) {
      removed = null
    }
  }
</script>

<section aria-labelledby="badminton-title">
  <h2 id="badminton-title">Sulgpall</h2>

  <label class="line">
    Kuupäev
    <input type="date" value={date} max="9999-12-31"
      oninput={(e) => (picked = e.currentTarget.value === today ? null : e.currentTarget.value)} />
  </label>
  <div class="quick" role="group" aria-label="Kestus">
    {#each options as option (option)}
      <button type="button" aria-pressed={!own && minutes === option}
        onclick={() => { own = false; minutes = option }}>
        {option} min
      </button>
    {/each}
    <button type="button" aria-pressed={own} onclick={() => { if (!own) minutes = ''; own = true }}>Oma aeg</button>
  </div>
  {#if own}
    <label class="line">
      Oma aeg
      <input type="text" autocomplete="off" enterkeyhint="done" placeholder="75 või 1:15" bind:value={minutes}
        {@attach (input) => input.focus()} />
    </label>
  {/if}
  <button type="button" class="btn" disabled={busy} onclick={add}>Lisa sulgpall</button>
  <p class={['small', { error: status?.error }]} role="status">{status?.text ?? ''}</p>

  {#if removed}
    <div class="undo">
      <span>Kustutatud: {formatShortDate(removed.date)}, {removed.minutes} min.</span>
      <button type="button" onclick={undo}>Võta tagasi</button>
    </div>
  {/if}
  <ul>
    {#each $recent ?? [] as row (row.id)}
      <li>
        <span>{formatShortDate(row.date)}, {formatWeekday(row.date)}</span>
        <span class="minutes">{row.minutes} min</span>
        <button type="button" aria-label="Kustuta: {formatShortDate(row.date)}, {row.minutes} min"
          onclick={() => remove(row)}>Kustuta</button>
      </li>
    {/each}
  </ul>
</section>

<style>
  section { margin-top: 24px; padding: 20px; background: var(--surface); border-radius: 20px; }
  .line { display: flex; align-items: center; justify-content: space-between; gap: 12px; min-height: 60px; }
  input {
    width: 170px;
    min-width: 0;
    height: 48px;
    padding: 0 12px;
    background: var(--bg);
    border: 1px solid var(--line);
    border-radius: 10px;
    text-align: right;
  }
  input::placeholder { color: var(--muted); }
  input[type='date'] { appearance: none; -webkit-appearance: none; }
  .quick { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; margin: 4px 0; }
  .quick button { min-height: 48px; padding: 0 2px; font-size: 16px; border: 1px solid var(--line); border-radius: 10px; font-weight: 600; }
  .quick button[aria-pressed='true'] { background: var(--raised); border-color: var(--accent); color: var(--accent); }
  .btn { margin-top: 8px; }
  p { min-height: 22px; margin-top: 8px; }
  ul { list-style: none; padding: 0; }
  li, .undo { display: flex; align-items: center; gap: 10px; min-height: 56px; border-bottom: 1px solid var(--line); }
  li span:first-child, .undo span { flex: 1; min-width: 0; }
  .minutes { white-space: nowrap; font-weight: 600; }
  li button, .undo button { min-height: 48px; min-width: 56px; color: var(--muted); font-size: 15px; }
  .undo button { color: var(--accent); font-weight: 650; }
</style>
