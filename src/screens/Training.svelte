<script module lang="ts">
  // Survives tab changes, so that a day picked by hand stays picked until midnight.
  let remembered: { date: string; day: string } | null = null
</script>

<script lang="ts">
  import Badminton from '../components/training/Badminton.svelte'
  import CustomSheet from '../components/training/CustomSheet.svelte'
  import ExerciseBlock from '../components/training/ExerciseBlock.svelte'
  import ExerciseEditor from '../components/training/ExerciseEditor.svelte'
  import ProgramSheet from '../components/training/ProgramSheet.svelte'
  import { localDate } from '../lib/dates'
  import { db } from '../lib/db/db'
  import { live } from '../lib/db/live'
  import type { SetLog } from '../lib/db/schema'
  import { byDayOrder, byOrder, loadSuggestedDay } from '../lib/training'

  let today = $state(localDate())
  let day = $state<string | null>(null)
  let editorOpen = $state(false)
  let programOpen = $state(false)
  let customOpen = $state(false)

  const data = live(async () => ({
    days: (await db.trainingDays.toArray()).sort(byDayOrder),
    exercises: (await db.exercises.toArray()).sort(byOrder),
    logs: await db.setLogs.toArray(),
  }))

  const days = $derived($data?.days.filter((d) => !d.archived) ?? [])
  const current = $derived(days.find((d) => d.id === day))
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
    const fallback = (chosen: string | null) => {
      // A tap on the picker may have come first.
      if (remembered?.date !== date) day = chosen
    }
    loadSuggestedDay(db, date).then(
      (s) => fallback(s?.day.id ?? null),
      (err) => {
        console.error(err)
        fallback(days[0]?.id ?? null)
      },
    )
  })

  function choose(next: string) {
    day = next
    remembered = { date: today, day: next }
  }

  /** After a change of program the chosen day may be hidden. */
  async function daysChanged() {
    const suggested = await loadSuggestedDay(db, today)
    const visible = await db.trainingDays.filter((d) => !d.archived).primaryKeys()
    if (day && visible.includes(day)) return
    remembered = null
    day = suggested?.day.id ?? null
  }

  const refresh = () => (today = localDate())
</script>

<svelte:document onvisibilitychange={refresh} />
<svelte:window onpageshow={refresh} onfocus={refresh} />

<header>
  <h1>Trenn</h1>
  <button type="button" disabled={!current} onclick={() => (editorOpen = true)}>Muuda harjutusi</button>
</header>

{#if $data && !$data.logs.length}
  <p class="muted small">Vali kava, mis sobib sinu varustuse ja ajaga. Harjutusi saab hiljem muuta.</p>
{/if}
<button type="button" class="program" onclick={() => (programOpen = true)}>Vaheta kava või päevi</button>

<div class="days" role="group" aria-label="Treeningpäev">
  {#each days as option (option.id)}
    <button type="button" aria-pressed={day === option.id} onclick={() => choose(option.id)}>
      {option.name}
    </button>
  {/each}
</div>

{#if programOpen && $data}
  <ProgramSheet days={$data.days} onclose={() => (programOpen = false)} onchanged={() => void daysChanged()} />
{/if}

{#if current && $data}
  {#each active as exercise (`${exercise.id}:${today}`)}
    <ExerciseBlock {exercise} {today} logs={logsBy.get(exercise.id) ?? []} onlogged={() => day && choose(day)} />
  {:else}
    <p class="empty muted">Selles päevas pole harjutusi.</p>
  {/each}

  <button type="button" class="btn custom" onclick={() => (customOpen = true)}>Lisa oma harjutus</button>
  {#if customOpen}
    <CustomSheet day={current} {today} onclose={() => (customOpen = false)} onlogged={() => day && choose(day)} />
  {/if}

  <Badminton {today} />

  {#if editorOpen}
    <ExerciseEditor day={current} exercises={dayExercises} onclose={() => (editorOpen = false)} />
  {/if}
{/if}

<style>
  header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; column-gap: 12px; }
  .program { min-height: 48px; padding: 0; color: var(--accent); font-weight: 600; }
  header button { min-height: 48px; color: var(--accent); font-weight: 600; }
  .days {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(76px, 1fr));
    margin-top: 12px;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: var(--radius);
  }
  .days button { min-height: 50px; padding: 4px 2px; overflow-wrap: anywhere; border-radius: 11px; color: var(--muted); font-size: 16px; font-weight: 600; }
  .days button[aria-pressed='true'] { background: var(--raised); color: var(--accent); }
  @media (max-width: 359px) {
    .days button { font-size: 15px; padding: 0; }
  }
  .custom { margin-top: 20px; }
  .empty { margin-top: 24px; }
</style>
