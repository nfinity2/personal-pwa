<script lang="ts">
  import Icon from '../components/Icon.svelte'
  import TodayBoard from '../components/TodayBoard.svelte'
  import { db } from '../lib/db/db'
  import { live } from '../lib/db/live'
  import { getSettings } from '../lib/db/settings'
  import { formatDayMonth, formatWeekday, localDate } from '../lib/dates'

  // An installed app can stay open overnight, so refresh the date on resume.
  let today = $state(localDate())
  const capital = (text: string) => text.charAt(0).toLocaleUpperCase('et') + text.slice(1)
  const settings = live(() => getSettings(db))
</script>

<svelte:document onvisibilitychange={() => (today = localDate())} />

<header>
  <div>
    <h1>{capital(formatWeekday(today))}</h1>
    <p class="muted">{formatDayMonth(today)}{$settings?.name ? `, tere, ${$settings.name}` : ''}</p>
  </div>
  <a href="#/seaded" aria-label="Seaded"><Icon name="seaded" /></a>
</header>
{#key today}
  <TodayBoard {today} />
{/key}

<style>
  header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 12px; }
  a {
    display: grid;
    place-items: center;
    width: 48px;
    height: 48px;
    margin-right: -11px;
    color: var(--text);
  }
</style>
