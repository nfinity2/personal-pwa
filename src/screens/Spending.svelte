<script lang="ts">
  import Icon from '../components/Icon.svelte'
  import { formatShortDate, localDate } from '../lib/dates'
  import { db } from '../lib/db/db'
  import { live } from '../lib/db/live'
  import { formatCents } from '../lib/numbers'
  import { attempt, today } from '../lib/recipes'
  import { addPurchase, deletePurchase, summarize } from '../lib/spending'

  const data = live(() => db.purchases.orderBy('date').reverse().toArray())
  const totals = $derived($data && summarize($data, $today))

  let date = $state(localDate())
  let sum = $state('')
  let error = $state('')

  async function add(e: SubmitEvent) {
    e.preventDefault()
    error = await attempt(() => addPurchase(db, date, sum))
    if (!error) sum = ''
  }

  async function remove(id: string) {
    error = await attempt(() => deletePurchase(db, id))
  }
</script>

<header>
  <a href="#/pood" aria-label="Tagasi"><Icon name="tagasi" /></a>
  <h1>Kulutused</h1>
</header>

{#if $data && totals}
  <dl>
    <div><dt>Sel nädalal</dt><dd class="main">{formatCents(totals.week)}</dd></div>
    <div><dt>Sel kuul</dt><dd>{formatCents(totals.month)}</dd></div>
    <div><dt>Eelmisel kuul</dt><dd>{formatCents(totals.lastMonth)}</dd></div>
  </dl>
  <p class="muted small">
    „Ostud tehtud“ kirjutab linnukesega kaupade summa siia ise, sinu sisestatud hindade järgi.
  </p>

  <form onsubmit={add}>
    <h2>Lisa ost</h2>
    <div class="fields">
      <label>Kuupäev <input type="date" max={$today} bind:value={date} /></label>
      <label>Summa (€) <input type="text" inputmode="decimal" autocomplete="off" bind:value={sum} /></label>
    </div>
    <button class="btn" disabled={!sum.trim()}>Lisa ost</button>
    <p class="error small" role="status">{error}</p>
  </form>

  {#if $data.length}
    <h2>Ostud</h2>
    <ul>
      {#each $data as p (p.id)}
        <li>
          <span class="what">
            {formatShortDate(p.date)}
            {#if p.unpriced}<span class="muted small">hinnata kaupu: {p.unpriced}</span>{/if}
          </span>
          <span>{formatCents(p.cents)}</span>
          <button type="button" aria-label="Kustuta ost {formatShortDate(p.date)}, {formatCents(p.cents)}" onclick={() => remove(p.id)}>×</button>
        </li>
      {/each}
    </ul>
  {/if}
{/if}

<style>
  header { display: flex; align-items: center; gap: 4px; margin: 0 0 16px -14px; }
  header a { display: grid; place-items: center; width: 48px; height: 48px; color: var(--text); }
  dl { margin: 0 0 12px; }
  dl div { display: flex; align-items: baseline; justify-content: space-between; gap: 12px; padding: 4px 0; }
  dt { color: var(--muted); }
  .main { font-size: 24px; font-weight: 700; }
  h2 { margin: 24px 0 8px; }
  .fields { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 10px; margin-bottom: 12px; }
  input {
    width: 100%;
    min-width: 0;
    height: 48px;
    margin-top: 6px;
    padding: 0 12px;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: 10px;
  }
  ul { list-style: none; padding: 0; }
  li { display: flex; align-items: center; gap: 8px; min-height: 56px; border-top: 1px solid var(--line); }
  li:last-child { border-bottom: 1px solid var(--line); }
  .what { flex: 1; display: grid; }
  li button { flex: none; width: 48px; height: 48px; font-size: 26px; color: var(--muted); }
</style>
