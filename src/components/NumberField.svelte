<script lang="ts">
  import { formatDecimal, formatMoney, parseDecimal } from '../lib/numbers'

  interface Props {
    label: string
    unit?: string
    value: number | null
    min?: number
    max: number
    decimals?: number
    /** Allow clearing the field, which saves null. */
    optional?: boolean
    /** Always show two decimals. */
    money?: boolean
    onsave: (value: number | null) => void
  }
  let { label, unit, value, min = 0, max, decimals = 0, optional = false, money = false, onsave }: Props = $props()

  const id = $props.id()
  const shown = $derived(
    value === null ? '' : money ? formatMoney(value) : formatDecimal(value, decimals),
  )
  // While editing, keep the typed text so that saving never rewrites it.
  let draft = $state<string | null>(null)
  let invalid = $state(false)

  function parse(text: string): number | null | undefined {
    if (text.trim() === '') return optional ? null : undefined
    const n = parseDecimal(text)
    if (n === null || n < min || n > max) return undefined
    return Number(n.toFixed(decimals)) === n ? n : undefined
  }

  // Save on every valid keystroke: iOS may close the app before blur fires.
  function oninput(e: Event & { currentTarget: HTMLInputElement }) {
    draft = e.currentTarget.value
    const parsed = parse(draft)
    invalid = parsed === undefined
    if (parsed !== undefined) onsave(parsed)
  }

  function onblur() {
    draft = null
    invalid = false
  }
</script>

<div class="field">
  <label for={id}>{label}</label>
  <span class="control">
    <input {id} type="text" inputmode={decimals ? 'decimal' : 'numeric'} autocomplete="off"
      enterkeyhint="done" value={draft ?? shown} placeholder={optional ? 'määramata' : ''}
      aria-invalid={invalid} aria-describedby={invalid ? `${id}-err` : undefined}
      {oninput} {onblur} onkeydown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
    {#if unit}<span class="muted unit">{unit}</span>{/if}
  </span>
  {#if invalid}
    <p id="{id}-err" class="error small">
      Sisesta arv vahemikus {formatDecimal(min, decimals)}–{formatDecimal(max, decimals)}.
    </p>
  {/if}
</div>

<style>
  .field {
    display: grid;
    grid-template-columns: 1fr auto;
    align-items: center;
    gap: 4px 16px;
    min-height: 60px;
    padding: 6px 0;
  }
  .control { display: flex; align-items: center; gap: 8px; }
  input {
    width: 112px;
    height: 48px;
    padding: 0 12px;
    text-align: right;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: 10px;
  }
  input::placeholder { color: var(--muted); }
  input[aria-invalid='true'] { border-color: var(--danger); }
  .unit { min-width: 34px; }
  p { grid-column: 1 / -1; }
</style>
