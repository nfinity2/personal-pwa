<script lang="ts">
  import { formatShortDate } from '../../lib/dates'
  import { db } from '../../lib/db/db'
  import { live } from '../../lib/db/live'
  import { formatDecimal } from '../../lib/numbers'
  import { weekAverage, weightTrend } from '../../lib/profile'
  import { attempt } from '../../lib/recipes'
  import NumberField from '../NumberField.svelte'

  let { today }: { today: string } = $props()
  // svelte-ignore state_referenced_locally
  const date = today
  const data = live(async () => {
    const logs = await db.weights.toArray()
    return { ...weightTrend(logs, date), average: weekAverage(logs, date) }
  })
  let error = $state('')

  // Clearing removes only today's entry, never the history.
  const save = async (kg: number | null) =>
    (error = await attempt(() => (kg === null ? db.weights.delete(date) : db.weights.put({ date, kg }))))
</script>

{#if $data}
  <NumberField label="Kaal täna" unit="kg" optional decimals={1} min={30} max={300} value={$data.today}
    onsave={(kg) => void save(kg)} />
  <p class="muted small">
    {#if $data.average !== null}7 päeva keskmine {formatDecimal($data.average, 1)} kg.
    {:else if $data.last}Viimati {formatDecimal($data.last.kg, 1)} kg, {formatShortDate($data.last.date)}.{/if}
    {#if $data.change !== null}
      Alates {formatShortDate($data.since!)}: {$data.change > 0 ? '+' : $data.change < 0 ? '−' : ''}{formatDecimal(Math.abs($data.change), 1)} kg.
    {/if}
  </p>
  {#if error}<p class="error small" role="alert">{error}</p>{/if}
{/if}
