<script lang="ts">
  import { db } from '../../lib/db/db'
  import { attempt } from '../../lib/recipes'
  import { saveDay } from '../../lib/training'

  /** Today's exercises in the order they were begun. */
  let { exerciseIds }: { exerciseIds: string[] } = $props()

  let name = $state('')
  let message = $state('')
  let error = $state('')

  async function save(e: SubmitEvent) {
    e.preventDefault()
    const chosen = name.trim()
    if (!chosen) return
    message = ''
    error = await attempt(() => saveDay(db, chosen, exerciseIds))
    if (error) return
    message = `Trenn „${chosen}“ on meeles.`
    name = ''
  }
</script>

<form onsubmit={save}>
  <label for="day-name">Jäta tänased harjutused trennina meelde</label>
  <div>
    <input id="day-name" type="text" autocomplete="off" maxlength="24" placeholder="Trenni nimi" bind:value={name} />
    <button class="btn" disabled={!name.trim()}>Jäta meelde</button>
  </div>
  <p class={['small', { error }]} role="status">{error || message}</p>
</form>

<style>
  form { margin-top: 24px; padding-top: 20px; border-top: 1px solid var(--line); }
  div { display: flex; gap: 8px; margin: 8px 0; }
  input {
    flex: 1;
    min-width: 0;
    height: 54px;
    padding: 0 14px;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: 10px;
  }
  input::placeholder { color: var(--muted); }
  .btn { width: auto; flex: none; padding: 0 16px; }
</style>
