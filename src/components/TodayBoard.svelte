<script lang="ts">
  import { exportBackup } from '../lib/backupFile'
  import { formatShortDate, localDate } from '../lib/dates'
  import { db } from '../lib/db/db'
  import { live } from '../lib/db/live'
  import { getSettings } from '../lib/db/settings'
  import { setCooked } from '../lib/food'
  import { backupDue } from '../lib/progress'
  import { loadDinner, saveKcal } from '../lib/today'
  import { openWorkout } from '../lib/started'
  import { loadLastWorkout, loadNextWorkout } from '../lib/training'
  import NumberField from './NumberField.svelte'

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

{#if $remind}
  <div class="remind">
    <p>{$remind.never ? 'Varukoopiat pole veel tehtud.' : 'Viimane varukoopia on üle kahe nädala vana.'}</p>
    <button type="button" class="link" onclick={() => run(() => exportBackup(db))}>Tee varukoopia</button>
  </div>
{/if}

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
    {const last = $derived($workout.last)}
    {const next = $derived($workout.next)}
    {#if last}
      <p>{last.date === today ? 'Täna tehtud' : `Viimati ${formatShortDate(last.date)}`}</p>
      <p class="muted small">{last.names.join(', ')}</p>
    {:else}
      <p class="muted">Ühtegi trenni pole veel kirjas.</p>
    {/if}
    {#if next && last?.date !== today}
      <p class="next">Järgmisena: {next.name}</p>
      <p class="muted small">{next.exercises.map((e) => e.name).join(', ')}</p>
      <div class="pair">
        <button type="button" class="btn" onclick={() => openWorkout(localDate(), next.exercises.map((e) => e.id))}>Alusta</button>
        <a class="btn" href="#/trenn">Muu trenn</a>
      </div>
    {:else}
      <div class="pair"><a class="btn" href="#/trenn">{last?.date === today ? 'Ava trenn' : 'Alusta trenni'}</a></div>
    {/if}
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
  .next { margin-top: 12px; }
  .remind {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    margin-bottom: 22px;
    padding: 6px 14px;
    background: var(--surface);
    border-radius: var(--radius);
  }
  .remind .link { flex: none; }
  .pair { display: flex; gap: 10px; margin-top: 14px; }
  .timetable { margin: 4px 0 10px; }
  a.btn { color: var(--text); text-decoration: none; }
</style>
