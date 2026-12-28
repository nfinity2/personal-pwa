<script lang="ts">
  import { db } from '../../lib/db/db'
  import { PROGRAMS, type Program } from '../../lib/db/programs'
  import type { TrainingDay } from '../../lib/db/schema'
  import { addDay, applyProgram, renameDay, setDayArchived } from '../../lib/training'
  import Sheet from '../Sheet.svelte'

  interface Props {
    /** All days in order, hidden ones included. */
    days: TrainingDay[]
    onclose: () => void
    onchanged: () => void
  }
  let { days, onclose, onchanged }: Props = $props()

  const active = $derived(days.filter((d) => !d.archived))
  const hidden = $derived(days.filter((d) => d.archived))
  const isCurrent = (p: Program) =>
    p.days.length === active.length && p.days.every((d) => active.some((a) => a.id === d.id))

  let chosen = $state.raw<Program | null>(null)
  let added = $state('')
  let message = $state('')
  let busy = $state(false)

  async function write(action: () => Promise<unknown>): Promise<boolean> {
    if (busy) return false
    busy = true
    message = ''
    try {
      await action()
      onchanged()
      return true
    } catch (err) {
      console.error(err)
      message = 'Salvestamine ebaõnnestus. Proovi uuesti.'
      return false
    } finally {
      busy = false
    }
  }

  async function add(e: SubmitEvent) {
    e.preventDefault()
    const name = added.trim()
    if (name && (await write(() => addDay(db, name)))) added = ''
  }

  function rename(day: TrainingDay, input: HTMLInputElement) {
    const name = input.value.trim()
    if (!name) input.value = day.name
    else if (name !== day.name) void write(() => renameDay(db, day.id, name))
  }
</script>

<Sheet title="Treeningkava" {onclose}>
  {#if chosen}
    <h3>Kas võtta kasutusele „{chosen.name}“?</h3>
    <p class="muted">Praegused päevad peidetakse. Harjutused ja tehtud seeriad jäävad alles ning kava saab tagasi vahetada.</p>
    <div class="stack">
      <button type="button" class="btn primary" disabled={busy}
        onclick={async () => { const p = chosen!; if (await write(() => applyProgram(db, p))) onclose() }}>Võta kasutusele</button>
      <button type="button" class="btn" onclick={() => (chosen = null)}>Loobu</button>
    </div>
  {:else}
    <h3>Valmis kavad</h3>
    <ul>
      {#each PROGRAMS as program (program.id)}
        <li>
          <button type="button" class="program" disabled={isCurrent(program)} onclick={() => (chosen = program)}>
            <span>{program.name}{isCurrent(program) ? ' (kasutusel)' : ''}</span>
            <span class="muted small">{program.note}</span>
          </button>
        </li>
      {/each}
    </ul>

    <h3>Minu päevad</h3>
    <ul>
      {#each active as day (day.id)}
        <li>
          <input type="text" autocomplete="off" maxlength="24" aria-label="Päeva nimi: {day.name}" value={day.name}
            onchange={(e) => rename(day, e.currentTarget)} />
          <button type="button" class="link" disabled={busy || active.length === 1} aria-label="Peida {day.name}"
            onclick={() => write(() => setDayArchived(db, day.id, true))}>Peida</button>
        </li>
      {/each}
    </ul>
    <form onsubmit={add}>
      <input type="text" autocomplete="off" maxlength="24" aria-label="Uue päeva nimi" placeholder="Uue päeva nimi" bind:value={added} />
      <button class="link" disabled={busy || !added.trim()}>Lisa</button>
    </form>

    {#if hidden.length}
      <details>
        <summary>Peidetud päevad: {hidden.length}</summary>
        <ul>
          {#each hidden as day (day.id)}
            <li>
              <span class="muted grow">{day.name}</span>
              <button type="button" class="link" disabled={busy} aria-label="Taasta {day.name}"
                onclick={() => write(() => setDayArchived(db, day.id, false))}>Taasta</button>
            </li>
          {/each}
        </ul>
      </details>
    {/if}
  {/if}
  <p class="error small" role="alert">{message}</p>
</Sheet>

<style>
  h3 { margin: 18px 0 6px; font-size: 17px; }
  ul { list-style: none; padding: 0; }
  li, form { display: flex; align-items: center; gap: 8px; padding: 6px 0; }
  li:has(.program) { padding: 0; border-bottom: 1px solid var(--line); }
  .program { flex: 1; display: grid; gap: 2px; padding: 10px 0; min-height: 60px; text-align: left; }
  .program:disabled { cursor: default; }
  .grow { flex: 1; }
  input {
    flex: 1;
    min-width: 0;
    height: 48px;
    padding: 0 14px;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: 10px;
  }
  input::placeholder { color: var(--muted); }
  .link { min-width: 64px; min-height: 48px; color: var(--accent); font-weight: 600; }
  .link:disabled { opacity: 0.4; }
  summary { min-height: 48px; display: flex; align-items: center; color: var(--muted); cursor: pointer; }
  .stack { display: grid; gap: 10px; margin-top: 18px; }
</style>
