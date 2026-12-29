<script lang="ts">
  import type { Snippet } from 'svelte'

  /** A weight plate whose rim fills up. */
  interface Props {
    /** 0 to 1; more than 1 counts as full. */
    share: number
    children?: Snippet
  }
  let { share, children }: Props = $props()

  const R = 88
  const LENGTH = 2 * Math.PI * R
  const filled = $derived(Math.max(0, Math.min(1, share)) * LENGTH)
</script>

<div class="plate">
  <svg viewBox="0 0 200 200" aria-hidden="true">
    <circle class="body" cx="100" cy="100" r="98" />
    <circle class="rim" cx="100" cy="100" r={R} stroke-width="20" />
    <!-- Round caps would show a dot at zero. -->
    <circle class="fill" cx="100" cy="100" r={R} stroke-width="20"
      stroke-dasharray={LENGTH} stroke-dashoffset={LENGTH - filled} transform="rotate(-90 100 100)" />
  </svg>
  {#if children}<div class="center">{@render children()}</div>{/if}
</div>

<style>
  .plate { position: relative; }
  svg { display: block; width: 100%; height: auto; }
  .body { fill: var(--surface); }
  .rim { fill: none; stroke: var(--raised); }
  .fill { fill: none; stroke: var(--accent); transition: stroke-dashoffset 0.5s cubic-bezier(0.2, 0.7, 0.2, 1); }
  .center { position: absolute; inset: 0; display: grid; place-content: center; justify-items: center; text-align: center; }
</style>
