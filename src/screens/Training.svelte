<script lang="ts">
  import { tick } from 'svelte'
  import Badminton from '../components/training/Badminton.svelte'
  import EntryForm from '../components/training/EntryForm.svelte'
  import ExerciseBlock from '../components/training/ExerciseBlock.svelte'
  import ExerciseEditor from '../components/training/ExerciseEditor.svelte'
  import ImportWorkout from '../components/training/ImportWorkout.svelte'
  import SaveDay from '../components/training/SaveDay.svelte'
  import Plate from '../components/Plate.svelte'
  import { localDate } from '../lib/dates'
  import { db } from '../lib/db/db'
  import { live } from '../lib/db/live'
  import type { SetLog, TrainingDay } from '../lib/db/schema'
  import { nextWorkout } from '../lib/progress'
  import { readStarted, takeFocus, withOpened, writeStarted, type Started } from '../lib/started'
  import { exercisesOf, knownExercises, type Entry } from '../lib/training'

  let today = $state(localDate())
  let editorOpen = $state(false)
  let saved = $state('')
  let started = $state.raw(readStarted())

  const data = live(async () => ({
    exercises: await db.exercises.toArray(),
    logs: await db.setLogs.toArray(),
    days: (await db.trainingDays.toArray()).sort((a, b) => a.name.localeCompare(b.name, 'et')),
  }))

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
  const known = $derived($data ? knownExercises($data.exercises, $data.logs, today) : [])
  const open = $derived(started.date === today ? started.items : {})

  /** A workout whose exercises are all hidden has nothing to open. */
  const days = $derived(($data?.days ?? []).filter((d) => exercisesOf(d, $data!.exercises).length))

  /** The workout that has waited longest is marked. */
  const next = $derived($data ? nextWorkout($data.days, $data.logs, today)?.id : null)

  function setOpen(items: Record<string, Started>) {
    started = { date: today, items }
    writeStarted(started)
  }

  /** Today's exercises in the order they were begun. */
  const current = $derived(
    ($data?.exercises ?? [])
      .flatMap((exercise) => {
        const times = (logsBy.get(exercise.id) ?? []).filter((l) => l.date === today).map((l) => l.at)
        const begun = open[exercise.id]
        if (!times.length && !begun) return []
        const at = [...times, ...(begun ? [begun.at] : [])].sort()[0]!
        return [{ exercise, at, plan: begun?.plan, logged: times.length > 0 }]
      })
      .sort((a, b) => (a.at < b.at ? -1 : 1)),
  )

  const visible = $derived(current.filter((c) => !c.exercise.archived).map((c) => c.exercise.id))

  async function added(id: string, entry: Entry, done: boolean) {
    saved = done ? 'Salvestatud.' : ''
    // Read here, because the live query may already include the new sets.
    const now = await db.setLogs.where('[exerciseId+date]').equals([id, today]).toArray()
    const count = Math.max(-1, ...now.map((l) => l.setIndex)) + 1
    const from = done ? count - entry.sets : count
    setOpen({ ...open, [id]: { plan: { entry, from }, at: open[id]?.at ?? new Date().toISOString() } })
    await show(id)
  }

  /** Opens every exercise of the day, in its own order. */
  async function startDay(day: TrainingDay) {
    const list = exercisesOf(day, $data!.exercises)
    setOpen(withOpened(started, today, list.map((e) => e.id)).items)
    saved = `Trenn „${day.name}“ on avatud.`
    await show(list[0]!.id)
  }

  async function show(id: string) {
    // The live query answers a moment after the write.
    for (let i = 0; i < 20; i++) {
      await tick()
      const block = document.getElementById(`exercise-${id}`)
      if (block) return block.scrollIntoView({ block: 'start' })
      await new Promise((r) => setTimeout(r, 25))
    }
  }

  const focus = takeFocus()
  if (focus) void show(focus)

  function drop(id: string) {
    const { [id]: _, ...items } = open
    setOpen(items)
  }

  const refresh = () => (today = localDate())
</script>

<svelte:document onvisibilitychange={refresh} />
<svelte:window onpageshow={refresh} onfocus={refresh} />

<header>
  <h1>Trenn</h1>
  {#if $data?.exercises.length}
    <button type="button" onclick={() => (editorOpen = true)}>Muuda harjutusi</button>
  {/if}
</header>

{#if $data}
  {#if $data.logs.length}
    <div class="links">
      <a class="btn" href="#/trenn/areng">Vaata arengut</a>
      <a class="btn" href="#/trenn/ajalugu">Ajalugu</a>
    </div>
  {/if}
  {#if days.length}
    <h2>Minu trennid</h2>
    <div class="days">
      {#each days as day (day.id)}
        <button type="button" aria-label={day.name} onclick={() => startDay(day)}>
          <span class="disc" aria-hidden="true"><Plate share={next === day.id ? 1 : 0} small>{day.name.charAt(0).toLocaleUpperCase('et')}</Plate></span>
          <span class="what">
            <span class="name">{day.name}</span>
            <span class="muted small">{exercisesOf(day, $data.exercises).map((e) => e.name).join(', ')}</span>
          </span>
        </button>
      {/each}
    </div>
    <h2>Lisa harjutus</h2>
  {/if}
  <EntryForm {today} {known} onadded={added} />
  <p class="sr" role="status">{saved}</p>

  {#each current as { exercise, plan, logged } (`${exercise.id}:${today}`)}
    <div id="exercise-{exercise.id}" class="block">
      <ExerciseBlock {exercise} {today} {plan} logs={logsBy.get(exercise.id) ?? []}
        onremove={logged ? undefined : () => drop(exercise.id)} />
    </div>
  {/each}

  {#if visible.length}<SaveDay exerciseIds={visible} />{/if}

  <ImportWorkout />

  <Badminton {today} />

  {#if editorOpen}
    <ExerciseEditor exercises={$data.exercises} days={$data.days} onclose={() => (editorOpen = false)} />
  {/if}
{/if}

<style>
  header { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; column-gap: 12px; }
  header button { min-height: 48px; color: var(--accent); font-weight: 600; }
  h2 { margin: 24px 0 8px; }
  .links { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px; margin-top: 12px; }
  .links .btn { padding: 0 8px; }
  .days { display: grid; gap: 8px; }
  .days button { display: flex; align-items: center; gap: 16px; padding: 12px 16px; text-align: left; background: var(--surface); border-radius: 20px; }
  .days button:active { background: var(--raised); }
  .disc { flex: none; width: 52px; font: 600 24px/1 var(--display); }
  .what { min-width: 0; display: grid; }
  .what .small { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .name { font: 600 24px/1.2 var(--display); overflow-wrap: anywhere; }
  .block { scroll-margin-top: env(safe-area-inset-top); }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
</style>
