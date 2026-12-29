<script lang="ts">
  import { exportBackup } from '../lib/backupFile'
  import { formatShortDate, localDate } from '../lib/dates'
  import { db } from '../lib/db/db'
  import { live } from '../lib/db/live'
  import { getSettings } from '../lib/db/settings'
  import { setCooked } from '../lib/food'
  import { backupDue } from '../lib/progress'
  import { loadDinner } from '../lib/today'
  import { openWorkout } from '../lib/started'
  import { loadLastWorkout, loadNextWorkout } from '../lib/training'
  import DishArt from './food/DishArt.svelte'
  import Food from './today/Food.svelte'
  import Weight from './today/Weight.svelte'

  // The parent remounts this component when the date changes.
  let { today }: { today: string } = $props()

  // svelte-ignore state_referenced_locally
  const date = today
  const dinner = live(() => loadDinner(db, date))
  const workout = live(async () => ({
    last: await loadLastWorkout(db, date),
    next: await loadNextWorkout(db, date),
  }))
  const remind = live(async () => {
    const { lastBackupAt } = await getSettings(db)
    const oldest = [
      await db.setLogs.orderBy('date').first(), await db.dayLogs.orderBy('date').first(), await db.weights.orderBy('date').first(),
    ].flatMap((row) => (row ? [row.date] : [])).sort()[0]
    return backupDue(lastBackupAt && localDate(new Date(lastBackupAt)), oldest ?? null, date)
      ? { never: lastBackupAt === null } : null
  })
  const settings = live(() => getSettings(db))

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

{#if $remind}
  <div class="remind">
    <p>{$remind.never ? 'Varukoopiat pole veel tehtud.' : 'Viimane varukoopia on üle kahe nädala vana.'}</p>
    <button type="button" class="link" onclick={() => run(() => exportBackup(db))}>Tee varukoopia</button>
  </div>
{/if}

<Food {today} />

<section class="card">
  <h2>Õhtusöök</h2>
  {#if $dinner}
    <div class="dinner">
      {#if $dinner.recipe}<div class="art"><DishArt recipe={$dinner.recipe} /></div>{/if}
      <div>
        <p class="title">{$dinner.recipe?.name ?? 'Retsept puudub'}</p>
        {#if $dinner.recipe}
          <p class="muted small">
            {$dinner.recipe.estimated ? '≈ ' : ''}{$dinner.recipe.kcal} kcal, {$dinner.recipe.protein} g valku, {$dinner.recipe.minutes} min
          </p>
        {/if}
      </div>
    </div>
    <div class="pair">
      <button class={['btn', { primary: !$dinner.dinner.used }]} onclick={() => {
        const { weekStart, dinner: d } = $dinner!
        return run(() => setCooked(db, weekStart, date, !d.used))
      }}>
        {$dinner.dinner.used ? 'Võta tagasi' : 'Tehtud ja söödud'}
      </button>
      <a class="btn" href="#/toit">Menüü</a>
    </div>
  {:else if $dinner === null}
    <p class="muted">Tänaseks pole õhtusööki plaanitud.</p>
    <div class="pair"><a class="btn" href="#/toit">Ava menüü</a><a class="btn" href="#/toit/retseptid">Retseptid</a></div>
  {/if}
</section>

<section class="card">
  <h2>Trenn</h2>
  {#if $workout}
    {const last = $derived($workout.last)}
    {const next = $derived($workout.next)}
    {#if next && last?.date !== today}
      <p class="title">Järgmisena: {next.name}</p>
      <p class="muted small">{next.exercises.map((e) => e.name).join(', ')}</p>
    {/if}
    {#if last}
      <p class={{ muted: next && last.date !== today, small: next && last.date !== today }}>
        {last.date === today ? 'Täna tehtud' : `Viimati ${formatShortDate(last.date)}`}: {last.names.join(', ')}
      </p>
    {:else}
      <p class="muted">Ühtegi trenni pole veel kirjas.</p>
    {/if}
    <div class="pair">
      {#if next && last?.date !== today}
        <button type="button" class="btn primary" onclick={() => openWorkout(localDate(), next.exercises.map((e) => e.id))}>Alusta</button>
        <a class="btn" href="#/trenn">Muu trenn</a>
      {:else}
        <a class="btn" href="#/trenn">{last?.date === today ? 'Ava trenn' : 'Alusta trenni'}</a>
      {/if}
    </div>
  {/if}
</section>

<section class="card">
  <Weight {today} />
</section>

{#if $settings}
  {#if $settings.timetableUrl}
    <a class="btn timetable" href={$settings.timetableUrl} target="_blank" rel="noopener noreferrer">Ava tunniplaan</a>
  {:else}
    <a class="link" href="#/seaded">Lisa tunniplaani link</a>
  {/if}
{/if}

<style>
  .card { margin-top: 12px; }
  h2 { margin-bottom: 12px; }
  .title { font-size: 19px; font-weight: 600; line-height: 1.3; }
  .dinner { display: grid; grid-template-columns: 96px minmax(0, 1fr); align-items: center; gap: 16px; }
  .art { margin: -4px 0 -4px -4px; }
  .link {
    display: inline-flex;
    align-items: center;
    min-height: 48px;
    padding: 0;
    color: var(--accent);
    font-weight: 600;
    text-decoration: none;
  }
  .remind {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 16px;
    padding: 8px 16px;
    background: var(--surface);
    border-radius: var(--radius);
  }
  .remind .link { flex: none; }
  .pair { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr); gap: 8px; margin-top: 16px; }
  .pair .btn { padding: 0 8px; }
  .timetable { margin-top: 12px; }
</style>
