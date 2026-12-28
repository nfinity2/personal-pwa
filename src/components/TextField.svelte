<script lang="ts">
  interface Props {
    label: string
    value: string
    placeholder?: string
    multiline?: boolean
  }
  let { label, value = $bindable(), placeholder = '', multiline = false }: Props = $props()
  const id = $props.id()
</script>

<div>
  <label for={id}>{label}</label>
  {#if multiline}
    <textarea {id} rows="6" {placeholder} bind:value></textarea>
  {:else}
    <input {id} type="text" autocomplete="off" {placeholder} bind:value />
  {/if}
</div>

<style>
  div { display: grid; gap: 6px; padding: 8px 0; }
  input, textarea {
    width: 100%;
    min-height: 48px;
    padding: 11px 14px;
    font: inherit;
    color: inherit;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: 10px;
    resize: vertical;
  }
  ::placeholder { color: var(--muted); }
</style>
