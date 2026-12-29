<script module lang="ts">
  interface Draft {
    /** Typed text per set; a set without an entry shows its prefill. */
    weights: Record<number, string>
    reps: Record<number, string>
    wanted: number
  }
  /** Unsaved input by exercise and date, so that looking at another tab does not lose it. */
  const drafts = new Map<string, Draft>()

  function draftOf(key: string): Draft {
    const known = drafts.get(key)
    if (known) return known
    const draft = $state<Draft>({ weights: {}, reps: {}, wanted: 0 })
    drafts.set(key, draft)
    return draft
  }
</script>

<script lang="ts">
  import { formatShortDate } from '../../lib/dates'
  import { db } from '../../lib/db/db'
  import type { Exercise, SetLog } from '../../lib/db/schema'
  import { formatDecimal } from '../../lib/numbers'
  import type { Plan } from '../../lib/started'
  import { isRecord } from '../../lib/progress'
  import { startRest, unlockAudio } from '../../lib/restTimer'
  import {
    deleteSet, lastSession, parseReps, parseWeight, prefill, saveSet, stepReps, stepWeight,
    suggestedWeight,
  } from '../../lib/training'
  import Stepper from './Stepper.svelte'

  interface Props {
    exercise: Exercise
    /** All logged sets of this exercise. */
    logs: SetLog[]
    today: string
    /** What was typed when the exercise was started. */
    plan?: Plan
    /** Fixing a past day: no rest timer. */
    past?: boolean
    /** Given while nothing is saved yet. */
    onremove?: () => void
  }
  let { exercise, logs, today, plan, past = false, onremove }: Props = $props()

  // The parent keys this component by exercise and date.
  // svelte-ignore state_referenced_locally
  const draftKey = `${exercise.id}:${today}`
  const draft = draftOf(draftKey)
  const { weights, reps } = draft

  const last = $derived(lastSession(logs, exercise.id, today))
  const todaySets = $derived(logs.filter((l) => l.date === today).sort((a, b) => a.setIndex - b.setIndex))
  const used = $derived(Math.max(past ? 0 : plan ? plan.from + plan.entry.sets : exercise.sets, ...todaySets.map((s) => s.setIndex + 1)))
  const count = $derived(Math.max(used, draft.wanted))
  const rows = $derived(
    Array.from({ length: count }, (_, i) => ({ i, saved: todaySets.find((s) => s.setIndex === i) })),
  )

  let editing = $state<number | null>(null)
  let invalid = $state<{ i: number; weight: boolean; reps: boolean } | null>(null)
  let failed = $state('')
  // Saving shrinks the row, so a double tap would otherwise also save the next set.
  let lockedUntil = 0

  // Bodyweight exercises need no weight; for others the first one is never guessed.
  const noWeight = $derived(exercise.incrementKg === 0 ? '0' : '')
  const next = (i: number): { weightKg: number | null; reps: number | null } => {
    const values = prefill(last, todaySets, i, exercise.repMin)
    // Sets saved after the start count more than the plan, and the plan more than earlier ones.
    const latest = todaySets.filter((s) => s.setIndex >= (plan?.from ?? 0)).at(-1)
    // Reps are never invented: without anything to go by the field stays empty.
    const reps = last ? values.reps : (latest?.reps ?? null)
    if (!plan) return { weightKg: last ? values.weightKg : (latest?.weightKg ?? null), reps }
    return { weightKg: latest?.weightKg ?? plan.entry.weightKg ?? values.weightKg, reps: plan.entry.reps ?? reps }
  }
  const weightText = (i: number, saved?: SetLog) => {
    const value = saved ? saved.weightKg : next(i).weightKg
    return weights[i] ?? (value === null ? noWeight : formatDecimal(value))
  }
  const repsText = (i: number, saved?: SetLog) =>
    reps[i] ?? String((saved ? saved.reps : next(i).reps) ?? '')

  const suggestion = $derived(suggestedWeight(exercise, last))
  const open = $derived(rows.filter((r) => !r.saved))
  const offer = $derived(
    suggestion !== null &&
      open.some((r) => parseWeight(weightText(r.i)) !== suggestion) &&
      !todaySets.some((s) => s.weightKg >= suggestion),
  )

  function applySuggestion() {
    if (suggestion === null) return
    for (const { i } of open) weights[i] = formatDecimal(suggestion)
    invalid = null
  }

  function clearDraft(i: number) {
    delete weights[i]
    delete reps[i]
    if (invalid?.i === i) invalid = null
  }

  function typed(drafts: Record<number, string>, i: number, text: string) {
    drafts[i] = text
    invalid = null
  }

  async function save(i: number, saved?: SetLog) {
    if (!saved && Date.now() < lockedUntil) return
    const weightKg = parseWeight(weightText(i, saved))
    const repCount = parseReps(repsText(i, saved))
    failed = ''
    if (weightKg === null || repCount === null) {
      invalid = { i, weight: weightKg === null, reps: repCount === null }
      return
    }
    lockedUntil = Date.now() + 600
    // Must happen inside the tap, before anything is awaited.
    if (!saved && !past) unlockAudio()
    try {
      await saveSet(db, { exerciseId: exercise.id, date: today, setIndex: i, weightKg, reps: repCount })
    } catch (err) {
      console.error(err)
      lockedUntil = 0
      failed = 'Seeriat ei õnnestunud salvestada. Proovi uuesti.'
      return
    }
    clearDraft(i)
    if (saved) editing = null
    else if (!past) startRest(exercise.restSec)
  }

  function edit(i: number) {
    clearDraft(i)
    editing = i
    failed = ''
  }

  function cancel(i: number) {
    clearDraft(i)
    editing = null
  }

  async function undo(set: SetLog) {
    failed = ''
    try {
      await deleteSet(db, set.id)
    } catch (err) {
      console.error(err)
      failed = 'Seeriat ei õnnestunud tühistada. Proovi uuesti.'
      return
    }
    // Keep the values at hand, so that a corrected set is one tap again.
    weights[set.setIndex] = formatDecimal(set.weightKg)
    reps[set.setIndex] = String(set.reps)
  }
</script>

<section aria-label={exercise.name}>
  <div class="head">
    <h2>{exercise.name}</h2>
  </div>
  <p class="muted small">
    {#if last}
      Eelmine kord {formatShortDate(last.date)}:
      {last.sets.map((s) => `${formatDecimal(s.weightKg)}\u00a0kg\u00a0×\u00a0${s.reps}`).join(', ')}
    {:else}
      Varasemaid seeriaid pole.
    {/if}
  </p>

  {#if offer && suggestion !== null}
    <button type="button" class="suggest" onclick={applySuggestion}>
      Proovi {formatDecimal(suggestion)} kg
    </button>
  {/if}

  <ol>
    {#each rows as { i, saved } (i)}
      <li>
        {#if saved && editing !== i}
          <div class="saved">
            <span class="number" aria-hidden="true">{i + 1}.</span>
            <span class="value">
              <span class="sr">Seeria {i + 1} salvestatud:</span>
              <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor"
                stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="m4 12.5 5 5L20 6.5" />
              </svg>
              {formatDecimal(saved.weightKg)}&nbsp;kg × {saved.reps}
              {#if isRecord(saved, logs)}<span class="record">Rekord</span>{/if}
            </span>
            <span class="tools">
            <button type="button" aria-label="Muuda seeriat {i + 1}" onclick={() => edit(i)}>Muuda</button>
            <button type="button" aria-label="Tühista seeria {i + 1}" onclick={() => undo(saved)}>Tühista</button>
            </span>
          </div>
        {:else}
          <div class="entry">
            <div class="inputs">
              <Stepper label="Seeria {i + 1} kaal" unit="kg" decimal value={weightText(i, saved)}
                invalid={invalid?.i === i && invalid.weight}
                oninput={(text) => typed(weights, i, text)}
                onstep={(d) => typed(weights, i,
                  formatDecimal(stepWeight(parseWeight(weightText(i, saved)), d * (exercise.incrementKg || 2.5))))} />
              <Stepper label="Seeria {i + 1} kordused" unit="krd" value={repsText(i, saved)}
                invalid={invalid?.i === i && invalid.reps}
                oninput={(text) => typed(reps, i, text)}
                onstep={(d) => typed(reps, i, String(stepReps(parseReps(repsText(i, saved)), d)))} />
            </div>
            <button type="button" class="save" aria-label="Salvesta seeria {i + 1}" onclick={() => save(i, saved)}>
              <span class="big">{i + 1}.</span>
              Salvesta
            </button>
          </div>
          {#if invalid?.i === i}
            <p class="error small" role="alert">
              {invalid.weight ? 'Sisesta kaal (0–1000, kuni 2 komakohta).' : 'Sisesta korduste arv.'}
            </p>
          {/if}
          {#if saved}
            <button type="button" class="plain" onclick={() => cancel(i)}>Loobu muutmisest</button>
          {/if}
        {/if}
      </li>
    {/each}
  </ol>

  {#if failed}<p class="error small" role="alert">{failed}</p>{/if}

  <div class="extra">
    <button type="button" class="plain" onclick={() => (draft.wanted = count + 1)}>Lisa seeria</button>
    {#if count > used}
      <button type="button" class="plain" onclick={() => { clearDraft(count - 1); draft.wanted = count - 1 }}>
        Eemalda lisaseeria
      </button>
    {/if}
    {#if onremove}<button type="button" class="plain" onclick={() => { drafts.delete(draftKey); onremove() }}>Loobu harjutusest</button>{/if}
  </div>
</section>

<style>
  section { margin-top: 12px; padding: 20px 16px 8px; background: var(--surface); border-radius: 20px; }
  .head { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; }
  h2 { min-width: 0; overflow-wrap: anywhere; }
  p { margin-top: 4px; }
  .suggest {
    min-height: 48px;
    margin-top: 10px;
    padding: 0 18px;
    border: 1px solid var(--accent);
    border-radius: var(--radius);
    color: var(--accent);
    font-weight: 650;
  }
  ol { list-style: none; padding: 0; margin-top: 12px; }
  li + li { margin-top: 12px; }
  .entry { display: grid; grid-template-columns: minmax(0, 1fr) 76px; gap: 8px; }
  .inputs { display: grid; gap: 6px; }
  .save {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    border-radius: var(--radius);
    background: var(--accent);
    color: var(--on-accent);
    font-size: 15px;
    font-weight: 650;
  }
  .save:active { opacity: 0.75; }
  .big { font: 600 30px/1.1 var(--display); }
  .saved {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    min-height: 52px;
    padding: 0 0 0 10px;
    background: var(--raised);
    border-radius: 10px;
  }
  .number { min-width: 22px; color: var(--muted); }
  .record { padding: 2px 8px; border-radius: 6px; background: var(--accent); color: var(--on-accent); font: 600 13px/1.4 system-ui, sans-serif; }
  .value { flex: 1; display: flex; align-items: center; gap: 6px; font: 600 22px/1.2 var(--display); white-space: nowrap; }
  svg { color: var(--accent); flex: none; }
  .tools { margin-left: auto; white-space: nowrap; }
  .saved button { min-width: 48px; min-height: 48px; padding: 0 6px; color: var(--muted); font-size: 15px; }
  .plain { min-height: 48px; color: var(--accent); font-weight: 600; }
  .extra { display: flex; flex-wrap: wrap; justify-content: space-between; column-gap: 16px; margin-top: 4px; }
  @media (max-width: 359px) {
    .entry { grid-template-columns: minmax(0, 1fr) 68px; gap: 6px; }
    .save { font-size: 14px; }
    .number { min-width: 18px; }
    .value { gap: 4px; font-size: 20px; }
    .saved { padding-left: 8px; }
    .saved button { padding: 0 4px; font-size: 14px; }
  }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
</style>
