<script lang="ts">
  import { db } from '../lib/db/db'
  import { live } from '../lib/db/live'
  import { getSettings } from '../lib/db/settings'
  import { setCooked } from '../lib/food'
  import { loadDinner, saveKcal } from '../lib/today'
  import { loadSuggestedDay } from '../lib/training'
  import NumberField from './NumberField.svelte'

  // The parent remounts this component when the date changes.
  let { today }: { today: string } = $props()

  // svelte-ignore state_referenced_locally
  const date = today
  const dinner = live(() => loadDinner(db, date))
  const workout = live(async () => {
    const suggestion = await loadSuggestedDay(db, date)
    if (!suggestion) return null
    const { day, loggedToday } = suggestion
    const exercises = await db.exercises.where('day').equals(day.id).filter((e) => !e.archived).sortBy('order')
    return { day, loggedToday, exercises }
  })
  const settings = live(() => getSettings(db))
  // Wrapped, so that "no entry yet" differs from "still loading".
  const kcal = live(async () => ({ value: (await db.dayLogs.get(date))?.kcal ?? null }))

  const left = $derived(($settings?.kcalTarget ?? 0) - ($kcal?.value ?? 0))

  let error = $state('')

  async function run(action: () => Promise<unknown>) {
    error = ''
    try {
      await action()
    } catch (err) {
      console.error(err)
      error = 'Salvestamine ebaõnnestus. Proovi uuesti.'
    }
  }
</script>

{#if error}<p class="error" role="alert">{error}</p>{/if}

<section>
  <h2>Kool</h2>
  {#if $settings}
    {#if $settings.timetableUrl}
      <a class="btn timetable" href={$settings.timetableUrl} target="_blank" rel="noopener noreferrer">Ava tunniplaan</a>
    {:else}
      <a class="link" href="#/seaded">Lisa tunniplaani link</a>
    {/if}
  {/if}
</section>

<section>
  <h2>Õhtusöök</h2>
  {#if $dinner}
    <p>{$dinner.recipe?.name ?? 'Retsept puudub'}{$dinner.dinner.used ? ' – valmistatud' : ''}</p>
    {#if $dinner.recipe}
      <p class="muted small">
        {$dinner.recipe.minutes} min, {$dinner.recipe.kcal} kcal, {$dinner.recipe.protein} g valku{$dinner.recipe.estimated ? ' (hinnanguline)' : ''}
      </p>
    {/if}
    <div class="pair">
      <a class="btn" href="#/toit">Ava menüü</a>
      <button class="btn" onclick={() => {
        const { weekStart, dinner: d } = $dinner!
        return run(() => setCooked(db, weekStart, date, !d.used))
      }}>
        {$dinner.dinner.used ? 'Võta tagasi' : 'Märgi tehtuks'}
      </button>
    </div>
  {:else if $dinner === null}
    <p class="muted">Tänaseks pole õhtusööki plaanitud.</p>
    <a class="link" href="#/toit">Ava menüü</a>
  {/if}
</section>

<section>
  <h2>Trenn</h2>
  {#if $workout}
    <p>{$workout.loggedToday ? 'Täna tehtud' : 'Järgmisena'}: {$workout.day.name}</p>
    <p class="muted small">{$workout.exercises.map((e) => e.name).join(', ')}</p>
    <div class="pair"><a class="btn" href="#/trenn">{$workout.loggedToday ? 'Ava trenn' : 'Alusta trenni'}</a></div>
  {/if}
</section>

<section>
  <h2>Kalorid</h2>
  {#if $kcal && $settings}
    <NumberField label="Täna söödud" unit="kcal" optional max={20000} value={$kcal.value}
      onsave={(v) => run(() => saveKcal(db, date, v))} />
    <p class="muted small">
      Eesmärk {$settings.kcalTarget} kcal{$kcal.value === null ? '' : left > 0 ? `, puudu ${left} kcal` : ', täis'}.
    </p>
  {/if}
</section>

<style>
  section + section { margin-top: 26px; padding-top: 24px; border-top: 1px solid var(--line); }
  h2 { margin-bottom: 8px; }
  .link {
    display: inline-flex;
    align-items: center;
    min-height: 48px;
    padding: 0;
    color: var(--accent);
    font-weight: 600;
    text-decoration: none;
  }
  .pair { display: flex; gap: 10px; margin-top: 14px; }
  .timetable { margin: 4px 0 10px; }
  a.btn { color: var(--text); text-decoration: none; }
</style>
