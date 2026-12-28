<script lang="ts">
  import Icon from '../components/Icon.svelte'
  import { formatLongDate } from '../lib/dates'

  // An installed app can stay open overnight, so refresh the date on resume.
  let now = $state(new Date())
</script>

<svelte:document onvisibilitychange={() => (now = new Date())} />

<header>
  <div>
    <h1>Täna</h1>
    <p class="muted">{formatLongDate(now)}</p>
  </div>
  <a href="#/seaded" aria-label="Seaded"><Icon name="seaded" /></a>
</header>
<p class="muted">Kooliasjad, õhtusöök ja trenn jõuavad siia 5. etapis.</p>

<style>
  header { display: flex; justify-content: space-between; align-items: flex-start; margin-bottom: 28px; }
  a {
    display: grid;
    place-items: center;
    width: 48px;
    height: 48px;
    margin-right: -11px;
    color: var(--text);
  }
</style>
