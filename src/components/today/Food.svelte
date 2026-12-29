<script lang="ts">
  import { addDays, formatShortDate, formatWeekday, weekday } from '../../lib/dates'
  import { db } from '../../lib/db/db'
  import { live } from '../../lib/db/live'
  import { getSettings } from '../../lib/db/settings'
  import { addKcal, averageKcal, loadWeek } from '../../lib/eating'
  import { undoEaten } from '../../lib/food'
  import { attempt } from '../../lib/recipes'
  import { saveKcal } from '../../lib/today'
  import NumberField from '../NumberField.svelte'
  import Plate from '../Plate.svelte'

  // The parent remounts this component when the date changes.
  let { today }: { today: string } = $props()
  // svelte-ignore state_referenced_locally
  const now = today

  const LETTERS = ['E', 'T', 'K', 'N', 'R', 'L', 'P']
  const data = live(async () => ({
    settings: await getSettings(db), week: await loadWeek(db, now),
    eaten: await db.eaten.where('date').above(addDays(now, -7)).sortBy('at'),
  }))

  let date = $state(now)
  let text = $state('')
  let editing = $state(false)
  let error = $state('')

  const target = $derived($data?.settings.kcalTarget ?? 1)
  const kcal = $derived($data?.week.find((d) => d.date === date)?.kcal ?? null)
  const left = $derived(target - (kcal ?? 0))
  const entries = $derived($data?.eaten.filter((e) => e.date === date) ?? [])
  const protein = $derived(entries.reduce((sum, e) => sum + e.protein, 0))
  const average = $derived($data && averageKcal($data.week, now))

  function choose(day: string) {
    date = day
    editing = false
    error = ''
  }

  async function add(e: SubmitEvent) {
    e.preventDefault()
    error = await attempt(() => addKcal(db, date, text))
    if (!error) text = ''
  }
</script>

{#if $data}
  <section aria-label="Kalorid">
    <div class="week" role="group" aria-label="Viimased seitse päeva">
      {#each $data.week as day (day.date)}
        <button type="button" aria-pressed={day.date === date} onclick={() => choose(day.date)}
          aria-label="{formatWeekday(day.date)}, {formatShortDate(day.date)}: {day.kcal === null ? 'sisestamata' : `${day.kcal} kcal`}">
          <span aria-hidden="true">{LETTERS[weekday(day.date) - 1]}</span>
          <Plate small share={(day.kcal ?? 0) / target} />
        </button>
      {/each}
    </div>

    <div class="big">
      <Plate share={(kcal ?? 0) / target} lettering="eesmärk {target} kcal">
        <p class="number">{kcal ?? 0}</p>
        <p class="muted small">{left > 0 ? `puudu ${left}` : left < 0 ? `üle ${-left}` : 'täis'}</p>
      </Plate>
    </div>
    {#if date !== now}
      <p class="which">{formatWeekday(date)}, {formatShortDate(date)} <button type="button" class="link" onclick={() => choose(now)}>Tagasi tänasesse</button></p>
    {/if}

    <form onsubmit={add}>
      <input type="text" inputmode="numeric" autocomplete="off" enterkeyhint="done" aria-label="Lisa kaloreid"
        placeholder="Lisa kcal" bind:value={text} />
      <button class="btn primary" disabled={!text.trim()}>Lisa</button>
    </form>
    <p class="error small" role="status">{error}</p>

    {#if entries.length}
      <ul>
        {#each entries as e (e.id)}
          <li>
            <span class="what">{e.name || 'Käsitsi lisatud'}</span>
            <span>{e.kcal}</span>
            <button type="button" aria-label="Eemalda {e.name || 'käsitsi lisatud'}, {e.kcal} kcal"
              onclick={async () => (error = await attempt(() => undoEaten(db, e.id)))}>×</button>
          </li>
        {/each}
      </ul>
    {/if}
    <p class="muted small foot">
      {#if protein}Kirjas valku {protein} g.{/if}
      {#if average}Keskmiselt {average.kcal} kcal ({average.days === 1 ? '1 päev' : `${average.days} päeva`}).{/if}
    </p>
    <button type="button" class="link" aria-expanded={editing} onclick={() => (editing = !editing)}>Muuda päeva summat</button>
    {#if editing}
      {#key date}
        <NumberField label="Söödud kokku" unit="kcal" optional max={20000} value={kcal}
          onsave={async (v) => (error = await attempt(() => saveKcal(db, date, v)))} />
      {/key}
    {/if}
  </section>
{/if}

<style>
  .week { display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 4px; }
  .week button { display: grid; justify-items: center; gap: 4px; padding: 8px 4px; border-radius: var(--radius); color: var(--muted); font-size: 14px; font-weight: 600; }
  .week button :global(.plate) { width: 32px; }
  .week [aria-pressed='true'] { background: var(--raised); color: var(--text); }
  .big { width: min(272px, 78%); margin: 20px auto 0; }
  .number { font: 600 28cqi/0.95 var(--display); }
  .which { display: flex; flex-wrap: wrap; align-items: center; justify-content: center; column-gap: 12px; margin-top: 8px; }
  form { display: grid; grid-template-columns: minmax(0, 1fr) 112px; gap: 8px; margin-top: 20px; }
  input { width: 100%; height: 56px; padding: 0 16px; background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); font-size: 20px; }
  input::placeholder { color: var(--muted); }
  form .btn { min-height: 56px; }
  ul { list-style: none; padding: 0; margin-top: 4px; }
  li { display: flex; align-items: center; gap: 8px; min-height: 48px; border-bottom: 1px solid var(--line); }
  .what { flex: 1; min-width: 0; overflow-wrap: anywhere; }
  li button { flex: none; width: 48px; height: 48px; margin-right: -12px; font-size: 26px; color: var(--muted); }
  .foot { margin-top: 12px; }
  .link { min-height: 48px; padding: 0; color: var(--accent); font-weight: 600; }
</style>
