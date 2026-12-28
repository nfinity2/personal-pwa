<script lang="ts">
  import type { Snippet } from 'svelte'

  interface Props {
    title: string
    onclose: () => void
    children: Snippet
  }
  let { title, onclose, children }: Props = $props()
  const id = $props.id()

  // Mount the component to open it; the parent unmounts it in onclose.
  function open(dialog: HTMLDialogElement) {
    dialog.showModal()
    document.documentElement.style.overflow = 'hidden'
    return () => (document.documentElement.style.overflow = '')
  }
</script>

<dialog {@attach open} aria-labelledby={id} {onclose}
  onclick={(e) => e.target === e.currentTarget && e.currentTarget.close()}>
  <div class="body">
    <header>
      <h2 {id}>{title}</h2>
      <button type="button" onclick={(e) => e.currentTarget.closest('dialog')?.close()}>Sulge</button>
    </header>
    {@render children()}
  </div>
</dialog>

<style>
  dialog {
    width: 100%;
    max-width: 560px;
    max-height: calc(100dvh - env(safe-area-inset-top) - 24px);
    margin: auto auto 0;
    padding: 0;
    border: 0;
    border-radius: 18px 18px 0 0;
    background: var(--bg);
    color: var(--text);
    overflow-y: auto;
    overscroll-behavior: contain;
  }
  dialog::backdrop { background: rgb(0 0 0 / 0.65); }
  .body { padding: 8px 20px calc(env(safe-area-inset-bottom) + 20px); }
  header {
    position: sticky;
    top: 0;
    z-index: 1;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 6px 0;
    background: var(--bg);
  }
  button { min-height: 48px; padding: 0 0 0 16px; color: var(--accent); font-weight: 600; }
</style>
