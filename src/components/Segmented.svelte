<script lang="ts" generics="T extends string | number">
  interface Props {
    label: string
    options: { value: T; label: string }[]
    /** Null while nothing is chosen. */
    value: T | null
    onselect: (value: T) => void
  }
  let { label, options, value, onselect }: Props = $props()
  const id = $props.id()
</script>

<div class="row">
  <span {id}>{label}</span>
  <div class="group" role="group" aria-labelledby={id}>
    {#each options as option (option.value)}
      <button type="button" aria-pressed={option.value === value} onclick={() => onselect(option.value)}>
        {option.label}
      </button>
    {/each}
  </div>
</div>

<style>
  .row {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 16px;
    min-height: 60px;
    padding: 6px 0;
  }
  .group {
    display: flex;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: 10px;
  }
  button { min-width: 48px; height: 48px; padding: 0 14px; border-radius: 9px; color: var(--muted); font-weight: 600; }
  button[aria-pressed='true'] { background: var(--raised); color: var(--accent); }
</style>
