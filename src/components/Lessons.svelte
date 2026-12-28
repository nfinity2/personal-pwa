<script lang="ts">
  import { formatShortDate, formatWeekday } from '../lib/dates'
  import { db } from '../lib/db/db'
  import { live } from '../lib/db/live'
  import { loadLessonDay } from '../lib/lessons'

  // The parent remounts this component when the date changes.
  let { today }: { today: string } = $props()

  const clock = () => new Date().toTimeString().slice(0, 5)
  let time = $state(clock())
  const minutes = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3))
  const minutesLeft = (end: string) => minutes(end) - minutes(time)
  $effect(() => {
    const tick = setInterval(() => (time = clock()), 15_000)
    return () => clearInterval(tick)
  })

  const query = $derived.by(() => {
    const now = time
    // Wrapped, so that "no lessons" differs from "still loading".
    return live(async () => ({ day: await loadLessonDay(db, today, now) }))
  })
  // Keep the last answer while the next one loads, so the list never blinks.
  let shown = $state.raw<{ day: Awaited<ReturnType<typeof loadLessonDay>> }>()
  $effect(() => {
    if ($query) shown = $query
  })
  const day = $derived(shown?.day)
</script>

<svelte:document onvisibilitychange={() => (time = clock())} />

{#if shown}
  <section>
    <h2>Tunnid</h2>
    {#if day}
      {#if day.date !== today}
        <p class="muted small">Järgmised: {formatWeekday(day.date)}, {formatShortDate(day.date)}</p>
      {/if}
      <ul>
        {#each day.lessons as l (`${l.start}${l.name}${l.room}`)}
          {const isNow = $derived(day.date === today && l.start <= time && time < l.end)}
          {const over = $derived(day.date === today && l.end <= time)}
          <li class={{ now: isNow, over }}>
            <span class="time">{l.start}–{l.end}</span>
            <span class="name">{l.name}</span>
            <span class="muted small">{l.room}</span>
            {#if isNow}<span class="small state">Praegu, lõpuni {minutesLeft(l.end)} min</span>{/if}
          </li>
        {/each}
      </ul>
    {:else}
      <p class="muted">Tulevasi tunde pole.</p>
      <a href="#/seaded">Lisa tunniplaan</a>
    {/if}
  </section>
{/if}

<style>
  section { margin-bottom: 26px; padding-bottom: 24px; border-bottom: 1px solid var(--line); }
  h2 { margin-bottom: 8px; }
  ul { list-style: none; padding: 0; }
  li { display: grid; grid-template-columns: 108px minmax(0, 1fr) auto; gap: 4px 10px; align-items: baseline; padding: 7px 0; }
  .name { overflow-wrap: anywhere; }
  .time { color: var(--muted); white-space: nowrap; }
  .state { grid-column: 2 / -1; font-weight: 400; }
  .now, .now .time { color: var(--accent); font-weight: 650; }
  .over { opacity: 0.5; }
  a { display: inline-flex; align-items: center; min-height: 48px; color: var(--accent); font-weight: 600; text-decoration: none; }
</style>
