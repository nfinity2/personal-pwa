<script lang="ts">
  import Icon from '../components/Icon.svelte'
  import TodayBoard from '../components/TodayBoard.svelte'
  import { formatLongDate, localDate, parseDate } from '../lib/dates'

  // An installed app can stay open overnight, so refresh the date on resume.
  let today = $state(localDate())
</script>

<svelte:document onvisibilitychange={() => (today = localDate())} />

<header>
  <div>
    <h1>Täna</h1>
    <p class="muted">{formatLongDate(parseDate(today))}</p>
  </div>
  <a href="#/seaded" aria-label="Seaded"><Icon name="seaded" /></a>
</header>
{#key today}
  <TodayBoard {today} />
{/key}

<style>
  header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 24px; }
  a {
    display: grid;
    place-items: center;
    width: 48px;
    height: 48px;
    margin-right: -11px;
    color: var(--text);
  }
</style>
