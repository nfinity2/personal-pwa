<script lang="ts">
  interface Props {
    label: string
    unit: string
    value: string
    decimal?: boolean
    invalid?: boolean
    oninput: (text: string) => void
    onstep: (direction: -1 | 1) => void
  }
  let { label, unit, value, decimal = false, invalid = false, oninput, onstep }: Props = $props()
</script>

<div class="stepper">
  <button type="button" aria-label="{label}: vähenda" onclick={() => onstep(-1)}>−</button>
  <label>
    <input type="text" inputmode={decimal ? 'decimal' : 'numeric'} autocomplete="off" enterkeyhint="done"
      aria-label={label} aria-invalid={invalid} {value}
      onfocus={(e) => e.currentTarget.select()}
      oninput={(e) => oninput(e.currentTarget.value)}
      onkeydown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
    <span class="unit">{unit}</span>
  </label>
  <button type="button" aria-label="{label}: suurenda" onclick={() => onstep(1)}>+</button>
</div>

<style>
  .stepper { display: grid; grid-template-columns: 48px minmax(0, 1fr) 48px; gap: 4px; }
  button { height: 50px; border-radius: 10px; background: var(--raised); font-size: 26px; line-height: 1; }
  button:active { opacity: 0.7; }
  label {
    display: flex;
    align-items: center;
    height: 50px;
    padding-right: 8px;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: 10px;
  }
  label:focus-within { border-color: var(--accent); }
  label:has([aria-invalid='true']) { border-color: var(--danger); }
  input {
    width: 100%;
    min-width: 0;
    height: 100%;
    padding: 0 6px 0 8px;
    border: 0;
    background: none;
    text-align: right;
    font-size: 22px;
    font-weight: 650;
  }
  input:focus-visible { outline: none; }
  .unit { min-width: 1.8em; color: var(--muted); font-size: 14px; }
  @media (max-width: 359px) {
    label { padding-right: 4px; }
    input { padding: 0 4px 0 2px; font-size: 20px; }
    .unit { min-width: 1.6em; font-size: 13px; }
  }
</style>
