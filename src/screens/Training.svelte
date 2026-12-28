<script module lang="ts">
  import type { WorkoutDay } from '../lib/db/schema'

  // Survives tab changes, so that a day picked by hand stays picked until midnight.
  let remembered: { date: string; day: WorkoutDay } | null = null
</script>

<script lang="ts">
  import Badminton from '../components/training/Badminton.svelte'
  import ExerciseBlock from '../components/training/ExerciseBlock.svelte'
  import ExerciseEditor from '../components/training/ExerciseEditor.svelte'
  import { localDate } from '../lib/dates'
  import { db } from '../lib/db/db'
  import { live } from '../lib/db/live'
  import { WORKOUT_DAYS, type SetLog } from '../lib/db/schema'
  import { byOrder, DAY_LABELS, loadSuggestedDay } from '../lib/training'

  let today = $state(localDate())
  let day = $state<WorkoutDay | null>(null)
  let editorOpen = $state(false)

  const data = live(async () => ({
    exercises: (await db.exercises.toArray()).sort(byOrder),
    logs: await db.setLogs.toArray(),
  }))

  const dayExercises = $derived($data?.exercises.filter((e) => e.day === day) ?? [])
  const active = $derived(dayExercises.filter((e) => !e.archived))
  // Not Map.groupBy, which needs iOS 17.4.
  const logsBy = $derived.by(() => {
    const map = new Map<string, SetLog[]>()
    for (const log of $data?.logs ?? []) {
      const list = map.get(log.exerciseId)
      if (list) list.push(log)
      else map.set(log.exerciseId, [log])
    }
    return map
  })

  $effect(() => {
    const date = today
    if (remembered?.date === date) {
      day = remembered.day
      return
    }
    const fallback = (chosen: WorkoutDay) => {
      // A tap on the picker may have come first.
      if (remembered?.date !== date) day = chosen
    }
    loadSuggestedDay(db, date).then(
      (s) => fallback(s.day),
      (err) => {
        console.error(err)
        fallback(WORKOUT_DAYS[0])
      },
    )
  })

  function choose(next: WorkoutDay) {
    day = next
    remembered = { date: today, day: next }
  }

  const refresh = () => (today = localDate())
</script>

<svelte:document onvisibilitychange={refresh} />
<svelte:window onpageshow={refresh} onfocus={refresh} />

<header>
  <h1>Trenn</h1>
  <button type="button" disabled={!day} onclick={() => (editorOpen = true)}>Muuda harjutusi</button>
</header>

<div class="days" role="group" aria-label="Treeningpäev">
  {#each WORKOUT_DAYS as option (option)}
    <button type="button" aria-pressed={day === option} onclick={() => choose(option)}>
      {DAY_LABELS[option]}
    </button>
  {/each}
</div>

{#if day && $data}
  {#each active as exercise (`${exercise.id}:${today}`)}
    <ExerciseBlock {exercise} {today} logs={logsBy.get(exercise.id) ?? []} onlogged={() => day && choose(day)} />
  {:else}
    <p class="empty muted">Selles päevas pole harjutusi.</p>
  {/each}

  <Badminton {today} />

  {#if editorOpen}
    <ExerciseEditor {day} exercises={dayExercises} onclose={() => (editorOpen = false)} />
  {/if}
{/if}

<style>
  header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; column-gap: 12px; }
  header button { min-height: 48px; color: var(--accent); font-weight: 600; }
  .days {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    margin-top: 12px;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: var(--radius);
  }
  .days button { min-height: 50px; padding: 0 2px; border-radius: 11px; color: var(--muted); font-size: 16px; font-weight: 600; }
  .days button[aria-pressed='true'] { background: var(--raised); color: var(--accent); }
  @media (max-width: 359px) {
    .days button { font-size: 15px; padding: 0; }
  }
  .empty { margin-top: 24px; }
</style>
