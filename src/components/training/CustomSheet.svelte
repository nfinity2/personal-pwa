<script lang="ts">
  import { db } from '../../lib/db/db'
  import type { TrainingDay } from '../../lib/db/schema'
  import { logCustom, parseCustom } from '../../lib/training'
  import Sheet from '../Sheet.svelte'
  import TextField from '../TextField.svelte'

  interface Props {
    day: TrainingDay
    today: string
    onclose: () => void
    onlogged: () => void
  }
  let { day, today, onclose, onlogged }: Props = $props()

  const form = $state({ name: '', sets: '', reps: '', weight: '' })
  let message = $state('')
  let busy = $state(false)

  const numbers = [
    ['sets', 'Seeriaid', 'numeric'],
    ['reps', 'Kordusi', 'numeric'],
    ['weight', 'Kaal (kg)', 'decimal'],
  ] as const

  async function submit(e: SubmitEvent) {
    e.preventDefault()
    if (busy) return
    const result = parseCustom(form)
    if ('error' in result) {
      message = result.error
      return
    }
    busy = true
    message = ''
    try {
      await logCustom(db, day.id, today, result.entry)
      onlogged()
      onclose()
    } catch (err) {
      console.error(err)
      message = 'Salvestamine ebaõnnestus. Proovi uuesti.'
    } finally {
      busy = false
    }
  }
</script>

<Sheet title="Oma harjutus" {onclose}>
  <form onsubmit={submit}>
    <TextField label="Mis harjutus" placeholder="Kirjuta oma sõnadega" bind:value={form.name} />
    <div class="numbers">
      {#each numbers as [key, label, mode] (key)}
        <label>
          {label}
          <input type="text" inputmode={mode} autocomplete="off" placeholder={key === 'weight' ? '0' : ''} bind:value={form[key]} />
        </label>
      {/each}
    </div>
    <p class="muted small">
      Ilma raskuseta jäta kaal tühjaks. Harjutus jääb päeva „{day.name}“ alles, nii et järgmine kord on numbrid ees.
    </p>
    <p class="error small" role="alert">{message}</p>
    <button class="btn primary" disabled={busy}>Salvesta tehtuks</button>
  </form>
</Sheet>

<style>
  .numbers { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; margin: 8px 0 14px; }
  .numbers label { display: grid; gap: 6px; }
  input {
    width: 100%;
    height: 48px;
    padding: 0 12px;
    text-align: right;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: 10px;
  }
  input::placeholder { color: var(--muted); }
  .error { min-height: 22px; margin: 6px 0; }
</style>
