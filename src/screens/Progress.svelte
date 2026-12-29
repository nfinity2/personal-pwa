<script lang="ts">
  import Icon from '../components/Icon.svelte'
  import LineChart from '../components/LineChart.svelte'
  import Segmented from '../components/Segmented.svelte'
  import { formatShortDate } from '../lib/dates'
  import { db } from '../lib/db/db'
  import { live } from '../lib/db/live'
  import { formatDecimal } from '../lib/numbers'
  import { exerciseProgress, stalledFor, type Point } from '../lib/progress'
  import { today } from '../lib/recipes'
  import { knownExercises } from '../lib/training'

  const data = live(async () => ({
    // Hidden exercises keep their history here.
    exercises: (await db.exercises.toArray()).map((e) => ({ ...e, archived: false })),
    logs: await db.setLogs.toArray(),
    weights: await db.weights.orderBy('date').toArray(),
  }))

  const done = $derived(
    $data ? knownExercises($data.exercises, $data.logs, $today).filter((k) => k.last).map((k) => k.exercise) : [],
  )
  let chosen = $state('')
  const exercise = $derived(done.find((e) => e.id === chosen) ?? done[0])
  const progress = $derived(exercise && $data ? exerciseProgress($data.logs, exercise.id, $today) : null)
  let view = $state<'max' | 'top'>('max')
  /** Reps count too in the estimate, so 60 × 9 is above 60 × 6. */
  const estimated = $derived(view === 'max' && progress !== null && progress.estimates.length > 1)
  const stalled = $derived(progress ? stalledFor(progress, $today) : 0)
  const others = $derived(done.filter((e) => {
    const p = e.id !== exercise?.id && exerciseProgress($data!.logs, e.id, $today)
    return p && stalledFor(p, $today) > 0
  }))
  const weights = $derived<Point[]>(
    ($data?.weights ?? []).filter((w) => w.date <= $today).map((w) => ({ date: w.date, value: w.kg })),
  )
</script>

{#snippet table(points: Point[], unit: string)}
  <details>
    <summary>Näita tabelina</summary>
    <table>
      <thead><tr><th>Kuupäev</th><th>{unit}</th></tr></thead>
      <tbody>
        {#each [...points].reverse() as p (p.date)}
          <tr><td>{formatShortDate(p.date)}</td><td>{formatDecimal(p.value)}</td></tr>
        {/each}
      </tbody>
    </table>
  </details>
{/snippet}

<header>
  <a href="#/trenn" aria-label="Tagasi"><Icon name="tagasi" /></a>
  <h1>Areng</h1>
</header>

{#if $data}
  <section>
    <h2>Harjutused</h2>
    {#if exercise && progress}
      <select aria-label="Harjutus" value={exercise.id} onchange={(e) => (chosen = e.currentTarget.value)}>
        {#each done as e (e.id)}<option value={e.id}>{e.name}</option>{/each}
      </select>
      <p class="best">
        Parim: {progress.unit === 'kg' ? `${formatDecimal(progress.best.weightKg)} kg × ${progress.best.reps}` : `${progress.best.reps} kordust`}
        <span class="muted small">{formatShortDate(progress.best.date)}</span>
      </p>
      {#if stalled}
        <p>Viimased {stalled} trenni pole seda ületanud. Proovi järgmisel korral üks kordus rohkem.</p>
      {/if}
      {#if others.length}
        <p class="muted small">Paigal ka: {others.map((e) => e.name).join(', ')}.</p>
      {/if}
      {#if progress.points.length > 1}
        {#if progress.estimates.length > 1}
          <Segmented label="Graafik" value={view} onselect={(v) => (view = v)}
            options={[{ value: 'max', label: 'Jõud' }, { value: 'top', label: 'Kilod' }]} />
        {/if}
        {const points = $derived(estimated ? progress.estimates : progress.points)}
        {#key `${exercise.id}${estimated}`}<LineChart label={exercise.name} unit={progress.unit} {points} />{/key}
        <p class="muted small">
          {estimated
            ? 'Hinnang, kui palju tõstaksid ühe korra. Arvutatud raskusest ja kordustest (kuni 12).'
            : progress.unit === 'kg' ? 'Iga trenni raskeim seeria.' : 'Iga trenni pikim seeria.'}
        </p>
        {@render table(points, progress.unit)}
      {:else}
        <p class="muted">Graafik tekib, kui oled seda harjutust teinud kahel päeval.</p>
      {/if}
    {:else}
      <p class="muted">Ühtegi seeriat pole veel salvestatud.</p>
    {/if}
  </section>

  <section>
    <h2>Kehakaal</h2>
    {#if weights.length > 1}
      <LineChart label="Kehakaal" unit="kg" points={weights} />
      {@render table(weights, 'kg')}
    {:else}
      <p class="muted">Graafik tekib, kui oled kaalu sisestanud kahel päeval.</p>
    {/if}
    <a class="link" href="#/seaded">Sisesta kaal</a>
  </section>
{/if}

<style>
  header { display: flex; align-items: center; gap: 4px; margin: 0 0 20px -14px; }
  header a { display: grid; place-items: center; width: 48px; height: 48px; color: var(--text); }
  section + section { margin-top: 32px; }
  h2 { margin-bottom: 10px; }
  select {
    width: 100%;
    height: 48px;
    padding: 0 12px;
    font: inherit;
    color: inherit;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: 10px;
  }
  .best { margin-top: 16px; font: 600 26px/1.2 var(--display); }
  .best + p { margin-top: 8px; }
  summary { display: flex; align-items: center; min-height: 48px; color: var(--accent); font-weight: 600; cursor: pointer; }
  table { width: 100%; border-collapse: collapse; }
  th, td { padding: 8px 0; text-align: left; border-bottom: 1px solid var(--line); }
  th { color: var(--muted); font-weight: 600; font-size: 15px; }
  th:last-child, td:last-child { text-align: right; }
  .link { display: inline-flex; align-items: center; min-height: 48px; color: var(--accent); font-weight: 600; text-decoration: none; }
</style>
