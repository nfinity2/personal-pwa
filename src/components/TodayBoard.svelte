<script lang="ts">
  import { db } from '../lib/db/db'
  import { live } from '../lib/db/live'
  import type { Todo } from '../lib/db/schema'
  import { getSettings } from '../lib/db/settings'
  import { setCooked } from '../lib/food'
  import { newId } from '../lib/id'
  import { dueLabel, loadDinner, saveKcal, splitTodos } from '../lib/today'
  import { DAY_LABELS, loadSuggestedDay } from '../lib/training'
  import NumberField from './NumberField.svelte'
  import Sheet from './Sheet.svelte'
  import TextField from './TextField.svelte'

  // The parent remounts this component when the date changes.
  let { today }: { today: string } = $props()

  // svelte-ignore state_referenced_locally
  const date = today
  const todos = live(() => db.todos.toArray())
  const dinner = live(() => loadDinner(db, date))
  const workout = live(async () => {
    const { day, loggedToday } = await loadSuggestedDay(db, date)
    const exercises = await db.exercises.where('day').equals(day).filter((e) => !e.archived).sortBy('order')
    return { day, loggedToday, exercises }
  })
  const settings = live(() => getSettings(db))
  // Wrapped, so that "no entry yet" differs from "still loading".
  const kcal = live(async () => ({ value: (await db.dayLogs.get(date))?.kcal ?? null }))

  const lists = $derived(splitTodos($todos ?? []))
  const left = $derived(($settings?.kcalTarget ?? 0) - ($kcal?.value ?? 0))

  let text = $state('')
  let due = $state('')
  let editing = $state<Todo | null>(null)
  let showDone = $state(false)
  let error = $state('')

  async function run(action: () => Promise<unknown>): Promise<boolean> {
    error = ''
    try {
      await action()
      return true
    } catch (err) {
      console.error(err)
      error = 'Salvestamine ebaõnnestus. Proovi uuesti.'
      return false
    }
  }

  async function add(e: SubmitEvent) {
    e.preventDefault()
    const todo = {
      id: newId(), text: text.trim(), due: due || null, createdAt: new Date().toISOString(), doneAt: null,
    }
    if (!todo.text) return
    // Clear first, so that a double tap cannot add it twice.
    const typed = text
    text = ''
    if (await run(() => db.todos.add(todo))) due = ''
    else text = typed
  }

  const toggle = (todo: Todo) =>
    run(() => db.todos.update(todo.id, { doneAt: todo.doneAt ? null : new Date().toISOString() }))

  async function saveEdit() {
    if (!editing?.text.trim()) return
    const { id, text, due } = editing
    if (await run(() => db.todos.update(id, { text: text.trim(), due: due || null }))) editing = null
  }

  async function remove(id: string) {
    if (await run(() => db.todos.delete(id))) editing = null
  }
</script>

{#snippet row(todo: Todo)}
  <li>
    <label class="check">
      <input type="checkbox" checked={!!todo.doneAt} onchange={() => toggle(todo)} aria-label={todo.text} />
    </label>
    <button class={['todo', { done: todo.doneAt }]} onclick={() => (editing = { ...todo })}>
      <span>{todo.text}</span>
      {#if todo.due && !todo.doneAt}
        <span class={['small', todo.due < today ? 'error' : 'muted']}>{dueLabel(todo.due, today)}</span>
      {/if}
    </button>
  </li>
{/snippet}

{#if error}<p class="error" role="alert">{error}</p>{/if}

<section>
  <h2>Kool</h2>
  {#if $settings}
    {#if $settings.timetableUrl}
      <a class="btn timetable" href={$settings.timetableUrl} target="_blank" rel="noopener noreferrer">Ava tunniplaan</a>
    {:else}
      <a class="link" href="#/seaded">Lisa tunniplaani link</a>
    {/if}
  {/if}
  {#if $todos}
    <ul>
      {#each lists.open as todo (todo.id)}{@render row(todo)}{:else}
        <li class="muted">Kõik tehtud.</li>
      {/each}
    </ul>
    <form onsubmit={add}>
      <input class="text" type="text" placeholder="Uus ülesanne" aria-label="Uus ülesanne"
        autocomplete="off" enterkeyhint="done" bind:value={text} />
      {#if text.trim()}
        <div class="second">
          <label>Tähtaeg <input type="date" bind:value={due} /></label>
          <button class="btn primary">Lisa</button>
        </div>
      {/if}
    </form>
    {#if lists.done.length}
      <button class="link" aria-expanded={showDone} onclick={() => (showDone = !showDone)}>
        {showDone ? 'Peida tehtud' : `Näita tehtuid (${lists.done.length})`}
      </button>
      {#if showDone}
        <ul>{#each lists.done as todo (todo.id)}{@render row(todo)}{/each}</ul>
        <button class="link" onclick={() => run(() => db.todos.bulkDelete(lists.done.map((t) => t.id)))}>
          Kustuta tehtud
        </button>
      {/if}
    {/if}
  {/if}
</section>

<section>
  <h2>Õhtusöök</h2>
  {#if $dinner}
    <p>{$dinner.recipe?.name ?? 'Retsept puudub'}{$dinner.dinner.used ? ' – valmistatud' : ''}</p>
    {#if $dinner.recipe}
      <p class="muted small">
        {$dinner.recipe.minutes} min, {$dinner.recipe.kcal} kcal, {$dinner.recipe.protein} g valku{$dinner.recipe.estimated ? ' (hinnanguline)' : ''}
      </p>
    {/if}
    <div class="pair">
      <a class="btn" href="#/toit">Ava menüü</a>
      <button class="btn" onclick={() => {
        const { weekStart, dinner: d } = $dinner!
        return run(() => setCooked(db, weekStart, date, !d.used))
      }}>
        {$dinner.dinner.used ? 'Võta tagasi' : 'Märgi tehtuks'}
      </button>
    </div>
  {:else if $dinner === null}
    <p class="muted">Tänaseks pole õhtusööki plaanitud.</p>
    <a class="link" href="#/toit">Ava menüü</a>
  {/if}
</section>

<section>
  <h2>Trenn</h2>
  {#if $workout}
    <p>{$workout.loggedToday ? 'Täna tehtud' : 'Järgmisena'}: {DAY_LABELS[$workout.day]}</p>
    <p class="muted small">{$workout.exercises.map((e) => e.name).join(', ')}</p>
    <div class="pair"><a class="btn" href="#/trenn">{$workout.loggedToday ? 'Ava trenn' : 'Alusta trenni'}</a></div>
  {/if}
</section>

<section>
  <h2>Kalorid</h2>
  {#if $kcal && $settings}
    <NumberField label="Täna söödud" unit="kcal" optional max={20000} value={$kcal.value}
      onsave={(v) => run(() => saveKcal(db, date, v))} />
    <p class="muted small">
      Eesmärk {$settings.kcalTarget} kcal{$kcal.value === null ? '' : left > 0 ? `, puudu ${left} kcal` : ', täis'}.
    </p>
  {/if}
</section>

{#if editing}
  <Sheet title="Muuda ülesannet" onclose={() => (editing = null)}>
    <TextField label="Ülesanne" bind:value={editing.text} />
    <label class="due">Tähtaeg <input type="date" bind:value={() => editing?.due ?? '', (v) => editing && (editing.due = v || null)} /></label>
    <div class="stack">
      <button class="btn primary" disabled={!editing.text.trim()} onclick={saveEdit}>Salvesta</button>
      <button class="btn error" onclick={() => editing && remove(editing.id)}>Kustuta</button>
    </div>
  </Sheet>
{/if}

<style>
  section + section { margin-top: 26px; padding-top: 24px; border-top: 1px solid var(--line); }
  h2 { margin-bottom: 8px; }
  ul { list-style: none; padding: 0; margin: 0 0 8px; }
  li { display: flex; align-items: stretch; min-height: 48px; }
  li.muted { align-items: center; }
  .check { display: grid; place-items: center; width: 48px; margin-left: -12px; flex: none; }
  .check input { width: 24px; height: 24px; margin: 0; accent-color: var(--accent); }
  .todo {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 12px;
    padding: 8px 0;
    text-align: left;
    overflow-wrap: anywhere;
  }
  .todo span:last-child:not(:first-child) { flex: none; }
  .todo.done { color: var(--muted); text-decoration: line-through; }
  .text, input[type='date'] {
    height: 48px;
    padding: 0 14px;
    background: var(--surface);
    border: 1px solid var(--line);
    border-radius: 10px;
  }
  .text { width: 100%; }
  .text::placeholder { color: var(--muted); }
  input[type='date'] { min-width: 150px; }
  .second { display: flex; flex-wrap: wrap; align-items: center; gap: 10px; margin-top: 10px; }
  .second label { flex: 1; display: flex; align-items: center; justify-content: space-between; gap: 10px; }
  .second .btn { width: auto; min-height: 48px; }
  .due { display: flex; align-items: center; justify-content: space-between; min-height: 60px; }
  .link {
    display: inline-flex;
    align-items: center;
    min-height: 48px;
    padding: 0;
    color: var(--accent);
    font-weight: 600;
    text-decoration: none;
  }
  .pair { display: flex; gap: 10px; margin-top: 14px; }
  .timetable { margin: 4px 0 10px; }
  a.btn { color: var(--text); text-decoration: none; }
  .stack { display: grid; gap: 10px; margin-top: 16px; }
</style>
