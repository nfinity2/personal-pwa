<script lang="ts">
  import Icon from '../components/Icon.svelte'
  import EntryForm from '../components/training/EntryForm.svelte'
  import ExerciseBlock from '../components/training/ExerciseBlock.svelte'
  import { addDays, formatDayMonth, formatWeekday } from '../lib/dates'
  import { db } from '../lib/db/db'
  import { live } from '../lib/db/live'
  import { history } from '../lib/progress'
  import { today } from '../lib/recipes'
  import { knownExercises } from '../lib/training'

  /** One day from the address, or nothing for the list. */
  let { date: raw }: { date: string | undefined } = $props()
  const date = $derived(raw && /^\d{4}-\d\d-\d\d$/.test(raw) && raw <= $today ? raw : undefined)

  const data = live(async () => ({ exercises: await db.exercises.toArray(), logs: await db.setLogs.toArray() }))
  const days = $derived($data ? history($data.logs) : [])
  const names = $derived(new Map($data?.exercises.map((e) => [e.id, e.name])))
  const day = $derived(days.find((d) => d.date === date))
  const known = $derived($data && date ? knownExercises($data.exercises, $data.logs, date) : [])

  // svelte-ignore state_referenced_locally
  let picked = $state(addDays($today, -1))
  let shown = $state(20)
</script>

<header>
  <a href={date ? '#/trenn/ajalugu' : '#/trenn'} aria-label="Tagasi"><Icon name="tagasi" /></a>
  <div>
    <h1>{date ? formatDayMonth(date) : 'Ajalugu'}</h1>
    {#if date}<p class="muted">{formatWeekday(date)}</p>{/if}
  </div>
</header>

{#if $data && date}
  {#each day?.exerciseIds ?? [] as id (`${id}:${date}`)}
    {const exercise = $derived($data.exercises.find((e) => e.id === id))}
    {#if exercise}
      <ExerciseBlock {exercise} today={date} past logs={$data.logs.filter((l) => l.exerciseId === id)} />
    {/if}
  {/each}
  <h2>Lisa harjutus</h2>
  {#key date}<EntryForm today={date} {known} past onadded={() => {}} />{/key}
{:else if $data}
  <form onsubmit={(e) => { e.preventDefault(); if (picked) location.hash = `#/trenn/ajalugu/${picked}` }}>
    <label for="past-day">Jäi trenn kirja panemata?</label>
    <div>
      <input id="past-day" type="date" max={$today} bind:value={picked} />
      <button class="btn">Ava päev</button>
    </div>
  </form>
  {#if days.length}
    <ul>
      {#each days.slice(0, shown) as d (d.date)}
        <li>
          <a href="#/trenn/ajalugu/{d.date}">
            <span class="when">{formatDayMonth(d.date)} <span class="muted small">{formatWeekday(d.date)}</span></span>
            <span class="muted small">{d.exerciseIds.map((id) => names.get(id)).join(', ')}</span>
          </a>
        </li>
      {/each}
    </ul>
    {#if days.length > shown}<button type="button" class="btn" onclick={() => (shown += 20)}>Näita varasemaid</button>{/if}
  {:else}
    <p class="muted">Ühtegi trenni pole veel kirjas.</p>
  {/if}
{/if}

<style>
  header { display: flex; align-items: center; gap: 4px; margin: 0 0 16px -14px; }
  header a { display: grid; place-items: center; width: 48px; height: 48px; color: var(--text); }
  h2 { margin: 28px 0 0; }
  form > div { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 8px; margin: 8px 0 20px; }
  input { min-width: 0; width: 100%; height: 54px; padding: 0 14px; background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); }
  input[type='date'] { appearance: none; -webkit-appearance: none; }
  ul { list-style: none; padding: 0; margin-bottom: 16px; }
  li + li { margin-top: 8px; }
  li a { display: grid; gap: 2px; padding: 14px 16px; color: var(--text); text-decoration: none; background: var(--surface); border-radius: 16px; }
  li a:active { background: var(--raised); }
  .when { font-weight: 600; }
</style>
