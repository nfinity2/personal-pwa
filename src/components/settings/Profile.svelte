<script lang="ts">
  import { untrack } from 'svelte'
  import { formatShortDate, localDate } from '../../lib/dates'
  import { db } from '../../lib/db/db'
  import { live } from '../../lib/db/live'
  import type { Goal, Settings } from '../../lib/db/schema'
  import { formatDecimal } from '../../lib/numbers'
  import { weightTrend } from '../../lib/profile'
  import { attempt } from '../../lib/recipes'
  import NumberField from '../NumberField.svelte'
  import Segmented from '../Segmented.svelte'

  interface Props {
    settings: Settings
    save: (patch: Partial<Omit<Settings, 'id'>>) => Promise<void>
  }
  let { settings, save }: Props = $props()

  const goals: { value: Goal; label: string }[] = [
    { value: 'gain', label: 'Juurde' },
    { value: 'keep', label: 'Hoian' },
    { value: 'lose', label: 'Alla' },
  ]
  const thisYear = new Date().getFullYear()
  const weights = live(async () => weightTrend(await db.weights.toArray(), localDate()))
  let error = $state('')

  // Clearing removes only today's entry, never the history.
  async function saveWeight(kg: number | null) {
    const date = localDate()
    error = await attempt(() => (kg === null ? db.weights.delete(date) : db.weights.put({ date, kg })))
  }
</script>

<h2>Profiil</h2>
<label class="text" for="profile-name">Nimi</label>
<input id="profile-name" class="box" type="text" autocomplete="off" maxlength="40" value={untrack(() => settings.name)}
  oninput={(e) => void save({ name: e.currentTarget.value.trim() })} />
<NumberField label="Sünniaasta" optional min={1920} max={thisYear} value={settings.birthYear}
  onsave={(birthYear) => void save({ birthYear })} />
<NumberField label="Pikkus" unit="cm" optional min={100} max={250} value={settings.heightCm}
  onsave={(heightCm) => void save({ heightCm })} />
{#if $weights}
  <NumberField label="Kaal täna" unit="kg" optional decimals={1} min={30} max={300} value={$weights.today}
    onsave={(kg) => void saveWeight(kg)} />
  {#if $weights.last && $weights.today === null}
    <p class="muted small">Viimati {formatDecimal($weights.last.kg, 1)} kg, {formatShortDate($weights.last.date)}.</p>
  {/if}
  {#if $weights.change !== null}
    <p class="muted small">
      Muutus alates {formatShortDate($weights.since!)}: {$weights.change > 0 ? '+' : $weights.change < 0 ? '−' : ''}{formatDecimal(Math.abs($weights.change), 1)} kg.
    </p>
  {/if}
{/if}
{#if error}<p class="error small" role="alert">{error}</p>{/if}
<Segmented label="Kaalu eesmärk" options={goals} value={settings.goal} onselect={(goal) => void save({ goal })} />
<label class="text" for="profile-avoid">Allergiad ja mida ma ei söö</label>
<input id="profile-avoid" class="box" type="text" autocomplete="off" maxlength="200" value={untrack(() => settings.avoid)}
  oninput={(e) => void save({ avoid: e.currentTarget.value.trim() })} />
<p class="muted small">
  Kõik peale nime läheb nädala nõuandja küsimusse. Menüü allergiaid ise ei arvesta: peida sobimatud retseptid.
</p>

<style>
  h2 { margin-bottom: 8px; }
  .text { display: block; margin-top: 8px; }
  .box {
    width: 100%;
    height: 48px;
    margin: 6px 0;
    padding: 0 14px;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: 10px;
  }
</style>
