<script lang="ts">
  import { db } from '../../lib/db/db'
  import { live } from '../../lib/db/live'
  import type { Settings } from '../../lib/db/schema'
  import { DEFAULT_ACCENT, DEFAULT_BACKGROUND, shrinkPhoto } from '../../lib/theme'

  interface Props {
    settings: Settings
    save: (patch: Partial<Omit<Settings, 'id'>>) => Promise<void>
  }
  let { settings, save }: Props = $props()

  const accents = [
    [DEFAULT_ACCENT, 'Kollane'], ['#ff9b54', 'Oranž'], ['#ff8a9a', 'Roosa'],
    ['#7cc4ff', 'Sinine'], ['#7fd6a4', 'Roheline'], ['#c5b3ff', 'Lilla'],
  ] as const
  const backgrounds = [
    [DEFAULT_BACKGROUND, 'Grafiit'], ['#000000', 'Must'], ['#101a2b', 'Tumesinine'],
    ['#10201a', 'Tumeroheline'], ['#241318', 'Veinpunane'], ['#1c1526', 'Tumelilla'],
  ] as const

  const hasPhoto = live(async () => (await db.images.where('id').equals('background').count()) > 0)
  let message = $state('')
  let busy = $state(false)

  async function pick(e: Event & { currentTarget: HTMLInputElement }) {
    const input = e.currentTarget
    const file = input.files?.[0]
    if (!file) return
    busy = true
    message = ''
    try {
      await db.images.put({ id: 'background', data: await shrinkPhoto(file) })
    } catch (err) {
      console.warn(err)
      message = 'Pilti ei saanud kasutada. Proovi teist pilti.'
    } finally {
      busy = false
      input.value = ''
    }
  }

  async function removePhoto() {
    message = ''
    try {
      await db.images.delete('background')
    } catch (err) {
      console.error(err)
      message = 'Salvestamine ebaõnnestus.'
    }
  }

  async function reset() {
    await save({ accent: DEFAULT_ACCENT, background: DEFAULT_BACKGROUND })
    await removePhoto()
  }

  const changed = $derived(
    settings.accent !== DEFAULT_ACCENT || settings.background !== DEFAULT_BACKGROUND || $hasPhoto === true,
  )
</script>

{#snippet colors(label: string, options: readonly (readonly [string, string])[], value: string, set: (c: string) => void)}
  <fieldset>
    <legend>{label}</legend>
    <div class="swatches">
      {#each options as [color, name] (color)}
        <button type="button" aria-label={name} aria-pressed={value === color} style:--swatch={color}
          onclick={() => set(color)}></button>
      {/each}
      <label class={['own', { chosen: !options.some(([c]) => c === value) }]} style:--swatch={value}>
        Oma
        <input type="color" aria-label="{label}: oma värv" {value} oninput={(e) => set(e.currentTarget.value)} />
      </label>
    </div>
  </fieldset>
{/snippet}

<h2>Välimus</h2>
{@render colors('Põhivärv', accents, settings.accent, (accent) => void save({ accent }))}
{@render colors('Tausta värv', backgrounds, settings.background, (background) => void save({ background }))}
<p class="muted small">Liiga hele taust või liiga tume põhivärv kohandatakse, et tekst jääks loetavaks.</p>

<div class="photo">
  <label class="btn file">
    {$hasPhoto ? 'Vaheta taustapilti' : 'Lisa taustapilt'}
    <input type="file" accept="image/*" disabled={busy} onchange={pick} />
  </label>
  {#if $hasPhoto}
    <label class="dim">
      Pildi tumedus
      <input type="range" min="40" max="90" step="5" value={settings.photoDim}
        oninput={(e) => void save({ photoDim: Number(e.currentTarget.value) })} />
    </label>
    <button type="button" class="btn" onclick={removePhoto}>Eemalda taustapilt</button>
  {/if}
  {#if changed}<button type="button" class="link" onclick={reset}>Taasta algne välimus</button>{/if}
</div>
<p class="error small" role="alert">{message}</p>

<style>
  h2 { margin-bottom: 8px; }
  fieldset { border: 0; padding: 0; margin: 12px 0; }
  legend { padding: 0; margin-bottom: 8px; }
  .swatches { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 8px; }
  .swatches button, .own {
    height: 48px;
    border: 1px solid var(--muted);
    border-radius: 10px;
    background: var(--swatch);
  }
  .swatches [aria-pressed='true'], .own.chosen { outline: 3px solid var(--text); outline-offset: -5px; }
  .own { position: relative; display: grid; place-items: center; background: var(--surface); border-bottom: 6px solid var(--swatch); font-size: 15px; font-weight: 600; }
  .own.chosen { outline-offset: 0; outline-width: 2px; }
  .own input { position: absolute; inset: 0; width: 100%; height: 100%; opacity: 0; cursor: pointer; }
  .photo { display: grid; gap: 10px; margin-top: 14px; }
  .file { position: relative; cursor: pointer; }
  .file input { position: absolute; inset: 0; opacity: 0; cursor: pointer; }
  .file:focus-within, .own:focus-within { outline: 2px solid var(--accent); outline-offset: 2px; }
  .dim { display: flex; align-items: center; justify-content: space-between; gap: 16px; min-height: 48px; }
  .dim input { flex: 1; min-width: 0; max-width: 200px; height: 48px; accent-color: var(--accent); }
  .link { min-height: 48px; padding: 0; justify-self: start; color: var(--accent); font-weight: 600; }
</style>
