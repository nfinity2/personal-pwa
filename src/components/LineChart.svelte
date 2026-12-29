<script lang="ts">
  import { daysBetween, formatShortDate } from '../lib/dates'
  import { formatDecimal } from '../lib/numbers'
  import { niceScale, type Point } from '../lib/progress'

  interface Props {
    label: string
    unit: string
    /** At least two, oldest first. */
    points: Point[]
  }
  let { label, unit, points }: Props = $props()

  const HEIGHT = 200
  const pad = { top: 12, right: 12, bottom: 28, left: 44 }

  let width = $state(0)
  let picked = $state<number | null>(null)

  const scale = $derived(niceScale(points.map((p) => p.value)))
  const days = $derived(daysBetween(points[0]!.date, points.at(-1)!.date))
  const x = (date: string) =>
    pad.left + (daysBetween(points[0]!.date, date) / days) * (width - pad.left - pad.right)
  const y = (value: number) =>
    pad.top + ((scale.max - value) / (scale.max - scale.min)) * (HEIGHT - pad.top - pad.bottom)

  const line = $derived(points.map((p, i) => `${i ? 'L' : 'M'}${x(p.date)} ${y(p.value)}`).join(''))
  // The points may change while one is picked.
  const shown = $derived(points[picked ?? points.length - 1] ?? points.at(-1)!)
  const text = (value: number) => `${formatDecimal(value)} ${unit}`

  function pick(e: PointerEvent & { currentTarget: SVGSVGElement }) {
    const at = e.clientX - e.currentTarget.getBoundingClientRect().left
    let nearest = 0
    points.forEach((p, i) => {
      if (Math.abs(x(p.date) - at) < Math.abs(x(points[nearest]!.date) - at)) nearest = i
    })
    picked = nearest
  }
</script>

<figure>
  <figcaption>
    <strong>{text(shown.value)}</strong>
    <span class="muted small">{formatShortDate(shown.date)}{picked === null ? ', viimane' : ''}</span>
  </figcaption>
  <div bind:clientWidth={width}>
    {#if width}
      <svg {width} height={HEIGHT} role="img" onpointerdown={pick} onpointermove={pick}
        onpointerleave={() => (picked = null)}
        aria-label="{label}: {text(points[0]!.value)} kuupäeval {formatShortDate(points[0]!.date)}, {text(points.at(-1)!.value)} kuupäeval {formatShortDate(points.at(-1)!.date)}">
        {#each scale.ticks as tick (tick)}
          <line class="grid" x1={pad.left} x2={width - pad.right} y1={y(tick)} y2={y(tick)} />
          <text x={pad.left - 8} y={y(tick)} dy="0.35em" text-anchor="end">{formatDecimal(tick)}</text>
        {/each}
        <text x={pad.left} y={HEIGHT - 6}>{formatShortDate(points[0]!.date)}</text>
        <text x={width - pad.right} y={HEIGHT - 6} text-anchor="end">{formatShortDate(points.at(-1)!.date)}</text>
        {#if picked !== null}
          <line class="cross" x1={x(shown.date)} x2={x(shown.date)} y1={pad.top} y2={HEIGHT - pad.bottom} />
        {/if}
        <path d={line} />
        {#each points.length <= 24 ? points : [] as p (p.date)}
          <circle cx={x(p.date)} cy={y(p.value)} r="4" />
        {/each}
        <circle class="shown" cx={x(shown.date)} cy={y(shown.value)} r="6" />
      </svg>
    {/if}
  </div>
</figure>

<style>
  figure { margin: 12px 0 8px; padding: 16px 12px 8px; background: var(--surface); border-radius: 20px; }
  figcaption { display: flex; align-items: baseline; gap: 10px; padding: 0 6px 8px; }
  strong { font: 600 34px/1 var(--display); }
  div { height: 200px; overflow: hidden; }
  /* A sideways drag reads values; an up or down drag still scrolls the page. */
  svg { display: block; touch-action: pan-y; user-select: none; -webkit-user-select: none; }
  text { fill: var(--muted); font-size: 13px; }
  .grid { stroke: var(--line); }
  .cross { stroke: var(--muted); }
  path { fill: none; stroke: var(--accent); stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
  circle { fill: var(--accent); stroke: var(--surface); stroke-width: 2; }
</style>
