<script lang="ts">
  import { db } from '../lib/db/db'
  import { live } from '../lib/db/live'
  import { getSettings } from '../lib/db/settings'
  import { themeTokens } from '../lib/theme'

  const settings = live(() => getSettings(db))
  const photo = live(async () => (await db.images.get('background'))?.data ?? null)

  $effect(() => {
    if (!$settings) return
    const tokens = themeTokens($settings.accent, $settings.background)
    const root = document.documentElement
    for (const [name, value] of Object.entries(tokens)) root.style.setProperty(name, value)
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', tokens['--bg']!)
  })

  // Small grey text needs to be lighter on a photo.
  $effect(() => {
    document.documentElement.classList.toggle('photo', !!$photo)
  })
</script>

{#if $photo && $settings}
  <div class="photo-bg" aria-hidden="true">
    <img src={$photo} alt="" />
    <div style:opacity={$settings.photoDim / 100}></div>
  </div>
{/if}

<style>
  .photo-bg { position: fixed; inset: 0; z-index: -1; }
  img, div div { position: absolute; inset: 0; width: 100%; height: 100%; }
  img { object-fit: cover; filter: brightness(0.6); }
  div div { background: var(--bg); }
</style>
