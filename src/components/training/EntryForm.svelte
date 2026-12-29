<script lang="ts">
  import { formatShortDate } from '../../lib/dates'
  import { db } from '../../lib/db/db'
  import { formatDecimal } from '../../lib/numbers'
  import { InputError } from '../../lib/recipes'
  import { logDone, parseEntry, startExercise, type Entry, type KnownExercise } from '../../lib/training'
  import TextField from '../TextField.svelte'

  interface Props {
    today: string
    /** Exercises done before, latest first. */
    known: KnownExercise[]
    /** For a past day: nothing to start, only to write down. */
    past?: boolean
    onadded: (exerciseId: string, entry: Entry, done: boolean) => void
  }
  let { today, known, past = false, onadded }: Props = $props()

  const SHOWN = 6
  const empty = { name: '', sets: '2', reps: '', weight: '' }
  let form = $state({ ...empty })
  let all = $state(false)
  let message = $state('')
  let busy = $state(false)

  const numbers = [
    ['sets', 'Seeriaid', 'numeric'],
    ['reps', 'Kordusi', 'numeric'],
    ['weight', 'Kaal (kg)', 'decimal'],
  ] as const

  function pick({ exercise, last }: KnownExercise) {
    message = ''
    const first = last?.sets[0]
    form = {
      name: exercise.name,
      sets: String(Math.min(10, last?.sets.length ?? exercise.sets)),
      reps: first ? String(first.reps) : '',
      weight: first?.weightKg ? formatDecimal(first.weightKg) : '',
    }
  }

  async function add(done: boolean) {
    if (busy) return
    const result = parseEntry(form, done)
    if ('error' in result) {
      message = result.error
      return
    }
    busy = true
    message = ''
    try {
      const { entry } = result
      const id = done ? await logDone(db, today, entry) : await startExercise(db, entry)
      form = { ...empty }
      onadded(id, entry, done)
    } catch (err) {
      if (!(err instanceof InputError)) console.error(err)
      message = err instanceof InputError ? err.message : 'Salvestamine ebaõnnestus. Proovi uuesti.'
    } finally {
      busy = false
    }
  }
</script>

<form onsubmit={(e) => { e.preventDefault(); void add(past) }}>
  {#if known.length}
    <p class="muted small">Varem tehtud. Puuduta ja numbrid tulevad ette.</p>
    <div class="known">
      {#each all ? known : known.slice(0, SHOWN) as item (item.exercise.id)}
        <button type="button" aria-pressed={form.name === item.exercise.name} onclick={() => pick(item)}>
          <span>{item.exercise.name}</span>
          {#if item.last}<span class="muted small">{formatShortDate(item.last.date)}</span>{/if}
        </button>
      {/each}
    </div>
    {#if known.length > SHOWN}
      <button type="button" class="link" onclick={() => (all = !all)}>{all ? 'Näita vähem' : `Näita kõiki (${known.length})`}</button>
    {/if}
  {/if}

  <TextField label="Mis harjutus" placeholder="Kirjuta oma sõnadega" bind:value={form.name} />
  <div class="numbers">
    {#each numbers as [key, label, mode] (key)}
      <label>
        {label}
        <input type="text" inputmode={mode} autocomplete="off" bind:value={form[key]} />
      </label>
    {/each}
  </div>
  <p class="error small" role="alert">{message}</p>
  <div class="actions">
    {#if past}
      <button type="submit" class="btn primary" disabled={busy}>Lisa sellele päevale</button>
    {:else}
      <button type="submit" class="btn primary" disabled={busy}>Alusta</button>
      <button type="button" class="btn" disabled={busy} onclick={() => add(true)}>Juba tehtud</button>
    {/if}
  </div>
  {#if !past}<p class="muted small">
    „Alusta“ laseb seeriad ükshaaval salvestada ja mõõdab puhkust. „Juba tehtud“ salvestab kõik korraga.
    Ilma raskuseta jäta kaal tühjaks.
  </p>{/if}
</form>

<style>
  form { margin-top: 16px; }
  .known { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin: 8px 0; }
  .known button {
    display: grid;
    align-content: center;
    min-height: 56px;
    padding: 8px 12px;
    text-align: left;
    overflow-wrap: anywhere;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: 10px;
  }
  .known button[aria-pressed='true'] { border-color: var(--accent); }
  .link { min-height: 48px; padding: 0; color: var(--accent); font-weight: 600; }
  .numbers { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; margin: 8px 0; }
  .numbers label { display: grid; gap: 6px; }
  input {
    width: 100%;
    height: 48px;
    padding: 0 12px;
    text-align: right;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: 10px;
  }
  .error { min-height: 22px; }
  .actions { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 8px; margin: 8px 0 12px; }
  .btn { padding: 0 8px; }
</style>
