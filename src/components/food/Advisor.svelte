<script lang="ts">
  import { loadQuestion } from '../../lib/advisor'
  import { db } from '../../lib/db/db'
  import { live } from '../../lib/db/live'
  import { today } from '../../lib/recipes'

  const query = $derived.by(() => {
    const day = $today
    return live(() => loadQuestion(db, day))
  })
  // Ready before the tap: iOS only allows sharing and copying right after one.
  const question = $derived($query)
  const canShare = typeof navigator.share === 'function'
  let message = $state('')

  async function copy() {
    if (!question) return
    try {
      await navigator.clipboard.writeText(question)
      message = 'Kopeeritud. Kleebi see oma AI-rakendusse.'
    } catch (err) {
      console.warn(err)
      message = 'Kopeerida ei saanud. Ava küsimus ja kopeeri tekst käsitsi.'
    }
  }

  async function share() {
    if (!question) return
    message = ''
    try {
      await navigator.share({ text: question })
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) await copy()
    }
  }
</script>

{#if question}
  <section>
    <h2>Nädala nõuandja</h2>
    <p class="muted small">
      Päevik paneb kokku küsimuse sinu menüü, kapi, hindade, eelarve ja profiili põhjal. Saada see AI-rakendusse, mida kasutad.
    </p>
    <div class="actions">
      {#if canShare}
        <button type="button" class="btn" onclick={share}>Küsi AI-lt</button>
      {/if}
      <button type="button" class="btn" onclick={copy}>Kopeeri küsimus</button>
    </div>
    <p class="small" role="status">{message}</p>
    <details>
      <summary>Vaata, mida saadetakse</summary>
      <pre>{question}</pre>
    </details>
  </section>
{/if}

<style>
  section { margin-top: 28px; padding-top: 24px; border-top: 1px solid var(--line); }
  h2 { margin-bottom: 6px; }
  .actions { display: flex; gap: 10px; margin: 14px 0 8px; }
  .btn { padding: 0 8px; }
  summary { min-height: 48px; display: flex; align-items: center; color: var(--accent); font-weight: 600; cursor: pointer; }
  pre { font: inherit; font-size: 15px; white-space: pre-wrap; overflow-wrap: anywhere; user-select: text; -webkit-user-select: text; }
</style>
