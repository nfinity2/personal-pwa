<script lang="ts">
  import type { Snippet } from 'svelte'

  /** A weight plate whose rim fills up. */
  interface Props {
    /** 0 to 1; more than 1 counts as full. */
    share: number
    /** Lettering along the lower edge, as on a real plate. */
    lettering?: string
    /** Leaves out the fine detail that a small plate has no room for. */
    small?: boolean
    children?: Snippet
  }
  let { share, lettering, small = false, children }: Props = $props()
  const id = $props.id()

  const R = 88
  const LENGTH = 2 * Math.PI * R
  const filled = $derived(Math.max(0, Math.min(1, share)) * LENGTH)
</script>

<div class="plate">
  <svg viewBox="0 0 200 200" aria-hidden="true">
    <circle class="body" cx="100" cy="100" r="98" />
    <circle class="rim" cx="100" cy="100" r={R} stroke-width={small ? 20 : 14} />
    <!-- Round caps would show a dot at zero. -->
    <circle class="fill" cx="100" cy="100" r={R} stroke-width={small ? 20 : 14}
      stroke-dasharray={LENGTH} stroke-dashoffset={LENGTH - filled} transform="rotate(-90 100 100)" />
    {#if !small}
      <circle class="groove" cx="100" cy="100" r="76" />
      {#each { length: 40 } as _, i (i)}
        <line class="tick" x1="100" x2="100" y1="27" y2={i % 10 ? 31 : 36} transform="rotate({i * 9} 100 100)" />
      {/each}
      {#if lettering}
        <path id="{id}-curve" d="M43 100A57 57 0 0 0 157 100" fill="none" />
        <text><textPath href="#{id}-curve" startOffset="50%" text-anchor="middle">{lettering}</textPath></text>
      {/if}
    {/if}
  </svg>
  {#if children}<div class="center">{@render children()}</div>{/if}
</div>

<style>
  .plate { position: relative; container-type: inline-size; }
  svg { display: block; width: 100%; height: auto; }
  .body { fill: var(--surface); }
  .rim { fill: none; stroke: var(--raised); }
  .fill { fill: none; stroke: var(--accent); transition: stroke-dashoffset 0.5s cubic-bezier(0.2, 0.7, 0.2, 1); }
  .groove { fill: none; stroke: var(--line); stroke-width: 1.5; }
  .tick { stroke: var(--muted); stroke-width: 1.2; opacity: 0.55; }
  text { fill: var(--muted); font: 600 13px var(--display); }
  .center { position: absolute; inset: 0 0 8%; display: grid; place-content: center; justify-items: center; text-align: center; }
</style>
