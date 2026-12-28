<script lang="ts">
  import { addRest, beep, formatClock, isStale, restEnd, secondsLeft, stopRest } from '../lib/restTimer'

  let now = $state(Date.now())
  let height = $state(0)
  const left = $derived($restEnd === null ? 0 : secondsLeft($restEnd, now))
  const running = $derived($restEnd !== null && left > 0)
  const shown = $derived($restEnd !== null)
  let beepedFor = 0

  $effect(() => {
    if ($restEnd === null) return
    now = Date.now()
    const tick = setInterval(() => (now = Date.now()), 250)
    return () => clearInterval(tick)
  })

  $effect(() => {
    const end = $restEnd
    if (end === null || left > 0 || beepedFor === end) return
    beepedFor = end
    // Stay silent when the app is only opened again long after the rest ended.
    if (document.visibilityState === 'visible' && now - end < 3000) beep()
  })

  function onvisibilitychange() {
    if (document.visibilityState !== 'visible') return
    now = Date.now()
    if ($restEnd !== null && isStale($restEnd, now)) stopRest()
    else if (running) void lockScreen()
  }

  let lock: WakeLockSentinel | null = null
  let wanted = false

  async function lockScreen() {
    if (!navigator.wakeLock || (lock && !lock.released)) return
    try {
      const next = await navigator.wakeLock.request('screen')
      // The timer may have ended, or another request won, while waiting.
      if (!wanted || (lock && !lock.released)) await next.release()
      else lock = next
    } catch {
      // Refused, for example in low power mode.
    }
  }

  $effect(() => {
    if (!running) return
    wanted = true
    void lockScreen()
    return () => {
      wanted = false
      lock?.release().catch(() => {})
      lock = null
    }
  })

  // The bar is fixed, so every page needs room to scroll its last content above it.
  $effect(() => {
    if (!shown) return
    document.body.style.paddingBottom = `${height}px`
    return () => (document.body.style.paddingBottom = '')
  })
</script>

<svelte:document {onvisibilitychange} />

{#if shown}
  <div class={['bar', { done: !running }]} role="group" aria-label="Puhketaimer" bind:offsetHeight={height}>
    <div class="time">
      <span class="caption">{running ? 'Puhkus' : 'Puhkus läbi'}</span>
      <span class="clock" role="timer">{formatClock(left)}</span>
    </div>
    <button type="button" onclick={() => addRest(30)}>+30 s</button>
    <button type="button" onclick={stopRest}>{running ? 'Lõpeta' : 'Sulge'}</button>
    <span class="sr" role="status">{running ? '' : 'Puhkus on läbi.'}</span>
  </div>
{/if}

<style>
  .bar {
    position: fixed;
    inset: auto 0 calc(env(safe-area-inset-bottom) + var(--tabbar));
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    padding: 8px calc(env(safe-area-inset-right) + 16px) 8px calc(env(safe-area-inset-left) + 20px);
    background: var(--raised);
    border-top: 1px solid var(--line);
  }
  .time { flex: 1; max-width: 340px; display: grid; }
  .caption { font-size: 14px; color: var(--muted); line-height: 1.2; }
  .clock { font-size: 34px; font-weight: 700; line-height: 1.1; }
  button {
    min-width: 76px;
    min-height: 52px;
    padding: 0 14px;
    border: 1px solid var(--muted);
    border-radius: var(--radius);
    font-weight: 650;
  }
  .done { background: var(--accent); color: var(--on-accent); }
  .done .caption { color: var(--on-accent); font-weight: 650; }
  .done button { border-color: var(--on-accent); }
  .done button:focus-visible { outline-color: var(--on-accent); }
  .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
</style>
