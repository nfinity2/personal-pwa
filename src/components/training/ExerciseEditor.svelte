<script lang="ts">
  import { db } from '../../lib/db/db'
  import type { Exercise, TrainingDay } from '../../lib/db/schema'
  import { formatDecimal } from '../../lib/numbers'
  import { shareText } from '../../lib/share'
  import { workoutText } from '../../lib/shareWorkout'
  import {
    deleteDay, exercisesOf, parseExercise, setArchived, updateExercise,
    type ExerciseForm,
  } from '../../lib/training'
  import Sheet from '../Sheet.svelte'
  import TextField from '../TextField.svelte'

  interface Props {
    /** All exercises, archived ones included. */
    exercises: Exercise[]
    days: TrainingDay[]
    onclose: () => void
  }
  let { exercises, days, onclose }: Props = $props()

  const sorted = $derived([...exercises].sort((a, b) => a.name.localeCompare(b.name, 'et')))
  const active = $derived(sorted.filter((e) => !e.archived))
  const archived = $derived(sorted.filter((e) => e.archived))

  let form = $state<ExerciseForm | null>(null)
  let editingId = $state<string | null>(null)
  let message = $state('')
  let notice = $state('')
  let busy = $state(false)

  function start(exercise: Exercise) {
    editingId = exercise.id
    message = ''
    form = {
      name: exercise.name,
      sets: String(exercise.sets),
      repMin: String(exercise.repMin),
      repMax: String(exercise.repMax),
      restSec: String(exercise.restSec),
      incrementKg: formatDecimal(exercise.incrementKg),
    }
  }

  async function write(action: () => Promise<void>): Promise<boolean> {
    if (busy) return false
    busy = true
    message = ''
    try {
      await action()
      return true
    } catch (err) {
      console.error(err)
      message = 'Salvestamine ebaõnnestus. Proovi uuesti.'
      return false
    } finally {
      busy = false
    }
  }

  async function submit(e: SubmitEvent) {
    e.preventDefault()
    if (!form || !editingId) return
    const result = parseExercise(form)
    if ('error' in result) {
      message = result.error
      return
    }
    const id = editingId
    if (await write(() => updateExercise(db, id, result.fields))) {
      form = null
    }
  }

  async function send(day: TrainingDay) {
    const url = location.origin + location.pathname
    const result = await shareText(workoutText(day.name, exercisesOf(day, exercises), url))
    notice = result === 'copied' ? 'Kopeeritud. Kleebi see sõnumisse.' : result === 'failed' ? 'Saata ei õnnestunud.' : ''
  }

  async function archive(id: string) {
    if (await write(() => setArchived(db, id, true))) form = null
  }

  const numbers = [
    ['sets', 'Seeriaid', 'numeric'],
    ['repMin', 'Kordusi vähemalt', 'numeric'],
    ['repMax', 'Kordusi kuni', 'numeric'],
    ['restSec', 'Puhkus sekundites', 'numeric'],
    ['incrementKg', 'Kaalu samm (kg)', 'decimal'],
  ] as const
</script>

<Sheet title="Muuda harjutusi" {onclose}>
  {#if form}
    <form onsubmit={submit} novalidate>
      <TextField label="Nimi" bind:value={form.name} />
      <div class="grid">
        {#each numbers as [key, label, mode] (key)}
          <label>
            {label}
            <input type="text" inputmode={mode} autocomplete="off" bind:value={form[key]} />
          </label>
        {/each}
      </div>
      <p class="error small" role="alert">{message}</p>
      <div class="actions">
        <button type="submit" class="btn primary" disabled={busy}>Salvesta</button>
        <button type="button" class="btn" onclick={() => { form = null; message = '' }}>Loobu</button>
        {#if editingId}
          <button type="button" class="link" disabled={busy} onclick={() => editingId && archive(editingId)}>
            Peida harjutus
          </button>
        {/if}
      </div>
    </form>
  {:else}
    <ul>
      {#each active as exercise (exercise.id)}
        <li>
          <button type="button" class="name" onclick={() => start(exercise)}>
            <span>{exercise.name}</span>
            <span class="muted small">
              {exercise.sets} × {exercise.repMin}–{exercise.repMax}, puhkus {exercise.restSec} s
            </span>
          </button>
        </li>
      {/each}
    </ul>
    <p class="error small" role="alert">{message}</p>

    {#if days.length}
      <h3>Minu trennid</h3>
      <ul>
        {#each days as day (day.id)}
          <li>
            <span class="day">
              {day.name}
              <span class="muted small">{exercisesOf(day, exercises).map((e) => e.name).join(', ')}</span>
            </span>
            {#if exercisesOf(day, exercises).length}
              <button type="button" class="link" aria-label="Saada trenn {day.name} sõbrale"
                onclick={() => send(day)}>Saada</button>
            {/if}
            <button type="button" class="link" aria-label="Kustuta trenn {day.name}"
              onclick={() => write(() => deleteDay(db, day.id))}>Kustuta</button>
          </li>
        {/each}
      </ul>
      <p class="muted small" role="status">{notice || 'Sõber saab harjutused ja seeriad, mitte sinu raskusi.'}</p>
    {/if}

    {#if archived.length}
      <h3>Peidetud</h3>
      <ul>
        {#each archived as exercise (exercise.id)}
          <li>
            <span class="archived">{exercise.name}</span>
            <button type="button" class="link" aria-label="Taasta: {exercise.name}"
              onclick={() => write(() => setArchived(db, exercise.id, false))}>Taasta</button>
          </li>
        {/each}
      </ul>
    {/if}
  {/if}
</Sheet>

<style>
  ul { list-style: none; padding: 0; margin-bottom: 8px; }
  li { display: flex; align-items: center; gap: 6px; padding: 6px 0; border-bottom: 1px solid var(--line); }
  .name { flex: 1; min-width: 0; min-height: 52px; display: grid; text-align: left; padding: 0; overflow-wrap: anywhere; }
  .day { flex: 1; min-width: 0; display: grid; overflow-wrap: anywhere; }
  .archived { flex: 1; min-width: 0; color: var(--muted); overflow-wrap: anywhere; }
  .link { min-height: 48px; padding: 0 8px; color: var(--accent); font-weight: 600; }
  h3 { margin: 24px 0 0; font-size: 17px; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; align-items: end; gap: 12px; padding: 8px 0; }
  label { display: grid; gap: 6px; }
  input {
    width: 100%;
    min-width: 0;
    height: 48px;
    padding: 0 14px;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: 10px;
  }
  p { min-height: 8px; margin: 4px 0 8px; }
  .actions { display: grid; gap: 10px; }
</style>
