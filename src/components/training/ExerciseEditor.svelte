<script lang="ts">
  import { db } from '../../lib/db/db'
  import type { Exercise, WorkoutDay } from '../../lib/db/schema'
  import { formatDecimal } from '../../lib/numbers'
  import {
    addExercise, DAY_LABELS, moveExercise, parseExercise, setArchived, updateExercise,
    type ExerciseForm,
  } from '../../lib/training'
  import Sheet from '../Sheet.svelte'
  import TextField from '../TextField.svelte'

  interface Props {
    day: WorkoutDay
    /** Exercises of this day, in order, archived ones included. */
    exercises: Exercise[]
    onclose: () => void
  }
  let { day, exercises, onclose }: Props = $props()

  const active = $derived(exercises.filter((e) => !e.archived))
  const archived = $derived(exercises.filter((e) => e.archived))

  let form = $state<ExerciseForm | null>(null)
  /** Null while adding a new exercise. */
  let editingId = $state<string | null>(null)
  let message = $state('')
  let busy = $state(false)

  function start(exercise?: Exercise) {
    editingId = exercise?.id ?? null
    message = ''
    form = {
      name: exercise?.name ?? '',
      sets: String(exercise?.sets ?? 2),
      repMin: String(exercise?.repMin ?? 8),
      repMax: String(exercise?.repMax ?? 12),
      restSec: String(exercise?.restSec ?? 120),
      incrementKg: formatDecimal(exercise?.incrementKg ?? 2.5),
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
    if (!form) return
    const result = parseExercise(form)
    if ('error' in result) {
      message = result.error
      return
    }
    const id = editingId
    if (await write(() => (id ? updateExercise(db, id, result.fields) : addExercise(db, day, result.fields)))) {
      form = null
    }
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

<Sheet title="Harjutused: {DAY_LABELS[day]}" {onclose}>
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
            Vii arhiivi
          </button>
        {/if}
      </div>
    </form>
  {:else}
    <ul>
      {#each active as exercise, i (exercise.id)}
        <li>
          <button type="button" class="name" onclick={() => start(exercise)}>
            <span>{exercise.name}</span>
            <span class="muted small">
              {exercise.sets} × {exercise.repMin}–{exercise.repMax}, puhkus {exercise.restSec} s
            </span>
          </button>
          <button type="button" class="move" aria-label="Liiguta üles: {exercise.name}" disabled={i === 0}
            onclick={() => write(() => moveExercise(db, exercise.id, -1))}>↑</button>
          <button type="button" class="move" aria-label="Liiguta alla: {exercise.name}"
            disabled={i === active.length - 1}
            onclick={() => write(() => moveExercise(db, exercise.id, 1))}>↓</button>
        </li>
      {/each}
    </ul>
    <p class="error small" role="alert">{message}</p>
    <button type="button" class="btn primary" onclick={() => start()}>Lisa harjutus</button>

    {#if archived.length}
      <h3>Arhiivis</h3>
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
  .move { flex: none; width: 48px; height: 48px; border-radius: 10px; background: var(--raised); font-size: 20px; }
  .move:disabled { opacity: 0.3; }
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
