<script lang="ts">
  import { db } from '../../lib/db/db'
  import { attempt } from '../../lib/recipes'
  import { importWorkout } from '../../lib/shareWorkout'

  let text = $state('')
  let message = $state('')
  let error = $state('')

  async function add(e: SubmitEvent) {
    e.preventDefault()
    message = ''
    let name = ''
    error = await attempt(async () => (name = await importWorkout(db, text)))
    if (error) return
    text = ''
    message = `Trenn „${name}“ on lisatud. Leiad selle lehe algusest.`
  }
</script>

<details>
  <summary>Lisa sõbra trenn</summary>
  <form onsubmit={add}>
    <label for="shared-workout">Kleebi sõbra saadetud sõnum</label>
    <textarea id="shared-workout" rows="4" bind:value={text}></textarea>
    <button class="btn" disabled={!text.trim()}>Lisa trenn</button>
  </form>
  <p class={['small', { error }]} role="status">{error || message}</p>
</details>

<style>
  details { margin-top: 16px; }
  summary { display: flex; align-items: center; min-height: 48px; color: var(--accent); font-weight: 600; cursor: pointer; }
  form { display: grid; gap: 8px; margin-bottom: 8px; }
  textarea {
    width: 100%;
    padding: 12px 14px;
    font: inherit;
    color: inherit;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: 10px;
    resize: vertical;
  }
</style>
