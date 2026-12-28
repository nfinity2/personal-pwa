<script lang="ts">
  import { untrack } from 'svelte'
  import Icon from '../components/Icon.svelte'
  import NumberField from '../components/NumberField.svelte'
  import Segmented from '../components/Segmented.svelte'
  import Look from '../components/settings/Look.svelte'
  import Profile from '../components/settings/Profile.svelte'
  import { formatDateTime, localDate } from '../lib/dates'
  import {
    BackupError, countRows, createBackup, parseBackup, restoreBackup,
    type Backup, type BackupErrorCode,
  } from '../lib/db/backup'
  import { db } from '../lib/db/db'
  import { live } from '../lib/db/live'
  import type { Settings, Store } from '../lib/db/schema'
  import { getSettings, updateSettings } from '../lib/db/settings'
  import { saveTextFile } from '../lib/files'
  import { parseHttpsUrl } from '../lib/url'
  import { requestPersistence, type PersistState } from '../lib/storage'

  const settings = live(() => getSettings(db))
  const s = $derived($settings)

  let persist = $state<PersistState>()
  requestPersistence().then((s) => (persist = s))

  let busy = $state(false)
  let message = $state<{ text: string; error?: boolean } | null>(null)
  let pending = $state.raw<Backup | null>(null)
  let fileInput = $state<HTMLInputElement>()

  const persistText: Record<PersistState, string> = {
    persisted: 'Andmed on selles seadmes püsivalt salvestatud.',
    'not-persisted':
      'Brauser võib andmed ruumipuudusel kustutada. Lisa rakendus avakuvale ja tee varukoopiaid.',
    unsupported: 'Püsivat salvestust ei saa siin kinnitada. Tee regulaarselt varukoopiaid.',
  }
  const importErrors: Record<BackupErrorCode, string> = {
    'not-json': 'See fail ei ole varukoopia.',
    'not-ours': 'See fail ei ole Päeviku varukoopia.',
    'too-new': 'Varukoopia on tehtud uuema versiooniga. Uuenda enne rakendust.',
    damaged: 'Varukoopia on vigane. Midagi ei muudetud.',
  }

  async function save(patch: Partial<Omit<Settings, 'id'>>) {
    try {
      await updateSettings(db, patch)
    } catch (err) {
      console.error(err)
      message = { text: 'Salvestamine ebaõnnestus.', error: true }
    }
  }

  let linkError = $state('')

  // Saves while typing, so that a paste is enough; an unfinished address waits.
  function saveLink(text: string, done: boolean) {
    const url = parseHttpsUrl(text)
    linkError = done && text.trim() && !url ? 'Link peab algama https:// ja olema terviklik.' : ''
    if (url || !text.trim()) void save({ timetableUrl: url })
  }

  async function exportData() {
    busy = true
    message = null
    try {
      const now = new Date()
      const json = JSON.stringify(await createBackup(db, now), null, 2)
      if (await saveTextFile(`paevik-${localDate(now)}.json`, json)) {
        await updateSettings(db, { lastBackupAt: now.toISOString() })
        message = { text: 'Varukoopia on tehtud.' }
      }
    } catch (err) {
      console.error(err)
      message = { text: 'Varukoopia tegemine ebaõnnestus.', error: true }
    } finally {
      busy = false
    }
  }

  async function chooseFile() {
    const file = fileInput?.files?.[0]
    if (!fileInput || !file) return
    message = null
    pending = null
    try {
      pending = parseBackup(await file.text())
    } catch (err) {
      const text = err instanceof BackupError ? importErrors[err.code] : 'Faili ei saanud lugeda.'
      message = { text, error: true }
    } finally {
      // Lets the same file be chosen again.
      fileInput.value = ''
    }
  }

  async function confirmImport() {
    if (!pending) return
    busy = true
    try {
      await restoreBackup(db, pending)
      // The file itself is now the newest copy of this data.
      await updateSettings(db, { lastBackupAt: pending.exportedAt })
      message = { text: 'Andmed on taastatud.' }
      pending = null
    } catch (err) {
      console.error(err)
      message = { text: 'Taastamine ebaõnnestus. Midagi ei muudetud.', error: true }
    } finally {
      busy = false
    }
  }

  const stores: { value: Store; label: string }[] = [
    { value: 'rimi', label: 'Rimi' },
    { value: 'coop', label: 'Coop' },
  ]
  const dinnerCounts = [2, 3, 4].map((n) => ({ value: n, label: String(n) }))
</script>

<header>
  <a href="#/tana" aria-label="Tagasi"><Icon name="tagasi" /></a>
  <h1>Seaded</h1>
</header>

{#if s}
  <section><Profile settings={s} {save} /></section>
  <section><Look settings={s} {save} /></section>

  <section>
    <h2>Toit</h2>
    <NumberField label="Päeva eesmärk" unit="kcal" value={s.kcalTarget} min={1000} max={9999}
      onsave={(v) => v !== null && save({ kcalTarget: v })} />
    <NumberField label="Õhtusöök vähemalt" unit="kcal" value={s.minDinnerKcal} min={100} max={3000}
      onsave={(v) => v !== null && save({ minDinnerKcal: v })} />
    <NumberField label="Nädala eelarve" unit="€" optional money decimals={2} max={999}
      value={s.budgetCents === null ? null : s.budgetCents / 100}
      onsave={(v) => save({ budgetCents: v === null ? null : Math.round(v * 100) })} />
    <Segmented label="Pood" options={stores} value={s.store} onselect={(store) => save({ store })} />
    <Segmented label="Õhtusööke nädalas" options={dinnerCounts} value={s.dinners}
      onselect={(dinners) => save({ dinners })} />
    <label class="switch-row">
      Kohvipiim nimekirja
      <input type="checkbox" role="switch" checked={s.coffeeMilk}
        onchange={(e) => save({ coffeeMilk: e.currentTarget.checked })} />
    </label>
    {#if s.coffeeMilk}
      <NumberField label="Kohvipiima nädalas" unit="ml" value={s.coffeeMilkMl} min={100} max={10000}
        onsave={(v) => v !== null && save({ coffeeMilkMl: v })} />
    {/if}
  </section>

  <section>
    <h2>Kool</h2>
    <label for="timetable-url">Tunniplaani link</label>
    <input id="timetable-url" class="url" type="url" inputmode="url" autocomplete="off" autocapitalize="off"
      spellcheck="false" placeholder="https://" value={untrack(() => s.timetableUrl ?? '')}
      aria-invalid={!!linkError} oninput={(e) => saveLink(e.currentTarget.value, false)}
      onchange={(e) => saveLink(e.currentTarget.value, true)} />
    <p class={['small', linkError ? 'error' : 'muted']} role="status">
      {linkError || 'Kleebi siia oma rühma avalik tunniplaan. Nupp ilmub Täna-vaatesse.'}
    </p>
  </section>

  <section>
    <h2>Andmed</h2>
    <p class="muted small">
      {s.lastBackupAt ? `Viimane varukoopia: ${formatDateTime(s.lastBackupAt)}.` : 'Varukoopiat pole veel tehtud.'}
      {persist ? persistText[persist] : ''}
    </p>
    <input bind:this={fileInput} type="file" accept=".json,application/json" hidden onchange={chooseFile} />

    {#if pending}
      <div class="confirm" role="alertdialog" aria-labelledby="confirm-title" aria-describedby="confirm-text">
        <h2 id="confirm-title">Asendada praegused andmed?</h2>
        <p id="confirm-text">
          Varukoopia: {formatDateTime(pending.exportedAt)}, kirjeid: {countRows(pending)}.
          Praegused andmed kustutatakse.
        </p>
        <div class="actions">
          <button class="btn primary" disabled={busy} onclick={confirmImport}>Asenda andmed</button>
          <button class="btn" disabled={busy} onclick={() => (pending = null)}>Loobu</button>
        </div>
      </div>
    {:else}
      <div class="actions">
        <button class="btn primary" disabled={busy} onclick={exportData}>Tee varukoopia</button>
        <button class="btn" disabled={busy} onclick={() => fileInput?.click()}>Taasta varukoopiast</button>
      </div>
    {/if}
    <p class={['small', { error: message?.error }]} role="status">{message?.text ?? ''}</p>
  </section>
{/if}

<style>
  header { display: flex; align-items: center; gap: 4px; margin: 0 0 20px -14px; }
  header a { display: grid; place-items: center; width: 48px; height: 48px; color: var(--text); }
  section + section { margin-top: 32px; padding-top: 28px; border-top: 1px solid var(--line); }
  h2 { margin-bottom: 8px; }
  .url {
    width: 100%;
    height: 48px;
    margin: 6px 0;
    padding: 0 14px;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: 10px;
  }
  .url::placeholder { color: var(--muted); }
  .url[aria-invalid='true'] { border-color: var(--danger); }
  .actions { display: grid; gap: 10px; margin: 16px 0 12px; }
  .confirm { padding: 18px; background: var(--surface); border-radius: var(--radius); margin: 16px 0 12px; }
  .confirm .actions { margin-bottom: 0; }

  .switch-row { display: flex; align-items: center; justify-content: space-between; min-height: 60px; }
  [role='switch'] {
    appearance: none;
    position: relative;
    width: 56px;
    height: 34px;
    border-radius: 17px;
    background: var(--raised);
    transition: background 0.15s;
  }
  [role='switch']::after {
    content: '';
    position: absolute;
    inset: 4px auto auto 4px;
    width: 26px;
    height: 26px;
    border-radius: 50%;
    background: var(--text);
    transition: transform 0.15s;
  }
  [role='switch']:checked { background: var(--accent); }
  [role='switch']:checked::after { transform: translateX(22px); background: var(--on-accent); }
</style>
