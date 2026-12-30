<script lang="ts">
  import { formatShortDate, formatWeekday } from '../../lib/dates'
  import { db } from '../../lib/db/db'
  import { live } from '../../lib/db/live'
  import { getSettings } from '../../lib/db/settings'
  import { COFFEE_MILK_ID, createPlan, loadPlan, setCooked } from '../../lib/food'
  import { formatCents } from '../../lib/numbers'
  import type { PlannerResult } from '../../lib/planner/planner'
  import { attempt, planReport, storeName, today } from '../../lib/recipes'
  import Sheet from '../Sheet.svelte'
  import DishArt from './DishArt.svelte'
  import Advisor from './Advisor.svelte'
  import SwapDinner from './SwapDinner.svelte'
  import RecipeView from './RecipeView.svelte'
  import { isTypical, withTypicalPrices } from '../../lib/typicalPrices'

  const query = $derived.by(() => {
    const day = $today
    return live(async () => ({
      settings: await getSettings(db),
      plan: await loadPlan(db, day),
      recipes: await db.recipes.toArray(),
      ingredients: await db.ingredients.toArray(),
      packages: withTypicalPrices(await db.packages.toArray()),
      pantry: await db.pantry.toArray(),
      shopping: await db.shopping.toArray(),
    }))
  })
  const data = $derived($query)

  let result = $state.raw<PlannerResult | null>(null)
  // A failed attempt knows more than the quick report, such as pantry stock that runs out.
  const report = $derived(result?.status === 'no-plan' ? result : data && planReport(data))
  const recipes = $derived(new Map(data?.recipes.map((r) => [r.id, r])))
  const ingredients = $derived(new Map(data?.ingredients.map((i) => [i.id, i])))
  const name = (id: string) => ingredients.get(id)?.name ?? id

  const plan = $derived(data?.plan ?? null)
  const budget = $derived(data?.settings.budgetCents ?? null)
  const priced = $derived(
    data?.packages.some((p) => p.store === data.settings.store && p.priceCents !== null) ?? false,
  )
  const missingIds = $derived(
    [...new Set(report?.missingPrices.flatMap((m) => m.ingredientIds))].sort((a, b) =>
      name(a).localeCompare(name(b), 'et'),
    ),
  )
  /** The total rests on prices that the user has not confirmed. */
  const approximate = $derived(data?.shopping.some((i) => i.source === 'plan' && isTypical(i)) ?? false)
  const milkUnpriced = $derived.by(() => {
    if (!data?.settings.coffeeMilk) return false
    const store = data.plan?.store ?? data.settings.store
    const known = data.packages.some(
      (p) => p.ingredientId === COFFEE_MILK_ID && p.store === store && p.priceCents !== null,
    )
    const listed = data.shopping.some(
      (i) => i.source === 'plan' && i.ingredientId === COFFEE_MILK_ID && i.priceCents === null,
    )
    return !known || listed
  })

  /** The recipes that need the fewest prices, so that the user knows where to start. */
  const nearest = $derived(
    [...(report?.missingPrices ?? [])].sort((a, b) => a.ingredientIds.length - b.ingredientIds.length).slice(0, 3),
  )

  let error = $state('')
  let busy = $state(false)
  let confirming = $state(false)
  let openDate = $state<string | null>(null)

  let swapping = $state(false)
  function close() {
    openDate = null
    swapping = false
  }
  /** Avoided ingredients in a dinner planned before they were marked. */
  const avoidedIn = (id: string) =>
    (recipes.get(id)?.ingredients ?? []).filter((a) => data?.settings.avoidIngredients.includes(a.ingredientId))
      .map((a) => name(a.ingredientId)).join(', ')

  const open = $derived(plan?.dinners.find((d) => d.date === openDate))
  const openRecipe = $derived(open && recipes.get(open.recipeId))
  const fromPantry = $derived(result?.plan?.ingredients.filter((i) => i.fromPantry > 0) ?? [])

  async function build() {
    confirming = false
    busy = true
    result = null
    error = await attempt(async () => (result = await createPlan(db)))
    busy = false
  }

  async function toggle(date: string, cooked: boolean) {
    if (!plan) return
    const weekStart = plan.weekStart
    // What the menu took from the pantry is out of date from here on.
    result = null
    error = await attempt(() => setCooked(db, weekStart, date, cooked))
  }
</script>

{#if data && report}
  {#if plan}
    <ul class="dinners">
      {#each plan.dinners as dinner (dinner.date)}
        {const recipe = $derived(recipes.get(dinner.recipeId))}
        {const done = $derived(dinner.used !== null)}
        <li class={['dinner', { done }]}>
          <button type="button" class="open" onclick={() => (openDate = dinner.date)}>
            {#if recipe}<span class="art"><DishArt {recipe} /></span>{/if}
            <span class="text">
            <span class={['small', dinner.date === $today ? 'today' : 'muted']}>
              {dinner.date === $today ? 'Täna, ' : ''}{formatWeekday(dinner.date)}, {formatShortDate(dinner.date)}{done ? ' · tehtud' : ''}
            </span>
            <span class="dish">{recipe?.name ?? 'Kustutatud retsept'}</span>
            {#if recipe}
              <span class="muted small">
                {recipe.estimated ? '≈ ' : ''}{recipe.kcal}&nbsp;kcal, {recipe.protein}&nbsp;g valku, {recipe.minutes}&nbsp;min
              </span>
            {/if}
            {#if !done && avoidedIn(dinner.recipeId)}
              <span class="error small">Sisaldab: {avoidedIn(dinner.recipeId)}</span>
            {/if}
            </span>
          </button>
          <button type="button" class="check" aria-pressed={done}
            aria-label="Tehtud: {recipe?.name}, {formatWeekday(dinner.date)}"
            onclick={() => toggle(dinner.date, !done)}>
            <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor"
              stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
              <path d="M5 12.5 10 17.5 19 7" />
            </svg>
          </button>
        </li>
      {/each}
    </ul>

    <dl>
      <div><dt>Ostud kokku</dt><dd class="total">{approximate ? 'umbes ' : ''}{formatCents(plan.totalCents)}</dd></div>
      <div><dt>Pood</dt><dd>{storeName(plan.store)}</dd></div>
      <div><dt>Eelarve</dt><dd>{budget === null ? 'määramata' : formatCents(budget)}</dd></div>
    </dl>
    {#if budget !== null && plan.totalCents > budget}
      <p class="error shortfall">Eelarvest jääb puudu {formatCents(plan.totalCents - budget)}</p>
    {/if}
    {#if approximate}
      <p class="muted small">Osa hindu on ligikaudsed. Tšeki sisselugemine asendab need päris hindadega.</p>
    {/if}
    {#if milkUnpriced}
      <p class="small">Kohvipiimal pole hinda, seega see pole summas.</p>
    {/if}
    <a class="link" href="#/pood">Ava ostunimekiri</a>

    {#if fromPantry.length}
      <p class="muted small">
        Kapist võetakse: {fromPantry
          .map((i) => `${name(i.ingredientId)} ${i.fromPantry} ${ingredients.get(i.ingredientId)?.unit ?? ''}`)
          .join(', ')}.
      </p>
    {/if}
  {:else if !priced}
    <p>
      Menüü koostamiseks on vaja {storeName(data.settings.store)} hindu. Sisesta pakendite hinnad,
      siis koostab rakendus odavaima menüü.
    </p>
    <a class="link" href="#/toit/hinnad">Sisesta hinnad</a>
  {:else}
    <p class="muted">Menüüd pole veel koostatud.</p>
  {/if}

  {#if result?.status === 'no-plan'}
    <p class="error" role="alert">
      {plan ? 'Uut menüüd ei saa veel koostada, praegune jäi alles.' : 'Menüüd ei saa veel koostada.'}
      Vähemalt kahel õhtusöögil peavad olema kõigi ainete {storeName(data.settings.store)} hinnad.
    </p>
    {#if nearest.length}
      <p class="small">Kõige vähem hindu on puudu siin:</p>
      <ul class="nearest small">
        {#each nearest as m (m.recipeId)}
          <li><strong>{recipes.get(m.recipeId)?.name}</strong>: {m.ingredientIds.map(name).join(', ')}</li>
        {/each}
      </ul>
    {/if}
  {/if}

  {#if confirming}
    <div class="confirm" role="alertdialog" aria-labelledby="replan-title" aria-describedby="replan-text">
      <h2 id="replan-title">Koostada uus menüü?</h2>
      <p id="replan-text">
        Praegune menüü ja selle ostunimekiri asendatakse. Linnukesega kaubad lähevad kappi ja kulutustesse,
        käsitsi lisatud kaubad jäävad alles.
      </p>
      <button type="button" class="btn primary" onclick={build}>Koosta uus menüü</button>
      <button type="button" class="btn" onclick={() => (confirming = false)}>Loobu</button>
    </div>
  {:else}
    <button type="button" class="btn primary build" disabled={busy}
      onclick={() => (plan ? (confirming = true) : build())}>
      {plan ? 'Koosta uus menüü' : 'Koosta menüü'}
    </button>
  {/if}
  <p class="error small" role="status">{error}</p>

  {#if missingIds.length || report.avoided.length || report.belowMinKcal.length || (milkUnpriced && !plan)}
    <section>
      {#if missingIds.length}
        <h2>Puuduvad hinnad ({storeName(data.settings.store)})</h2>
        <p>Menüüs saavad olla ainult retseptid, mille kõigil ainetel on hind. Praegu puudub {missingIds.length}.</p>
        <a class="link" href="#/toit/hinnad">Lisa puuduvad hinnad</a>
        <details>
          <summary>Näita puuduvaid hindu</summary>
          <p>{missingIds.map(name).join(', ')}</p>
        </details>
        <details>
          <summary>Välja jäävad retseptid: {report.missingPrices.length}</summary>
          <ul>
            {#each report.missingPrices as m (m.recipeId)}
              <li>
                {recipes.get(m.recipeId)?.name}
                <span class="muted small">puudu: {m.ingredientIds.map(name).join(', ')}</span>
              </li>
            {/each}
          </ul>
        </details>
      {/if}
      {#if report.avoided.length}
        <p class="small">
          Sinu profiili järgi jäävad menüüst välja:
          {report.avoided.map((id) => recipes.get(id)?.name).join(', ')}.
        </p>
      {/if}
      {#if report.belowMinKcal.length}
        <details>
          <summary>Alla {data.settings.minDinnerKcal} kcal ei võeta menüüsse: {report.belowMinKcal.length}</summary>
          <p>{report.belowMinKcal.map((id) => recipes.get(id)?.name).join(', ')}. Piiri saad muuta Seadetes.</p>
        </details>
      {/if}
      {#if milkUnpriced && !plan}
        <p class="small">Kohvipiimal pole hinda, seega see ei lähe kogusummasse.</p>
      {/if}
    </section>
  {/if}
{/if}

{#if data}<Advisor />{/if}

{#if open && openRecipe}
  <Sheet title={openRecipe.name} onclose={close}>
    {#if swapping && plan}
      <SwapDinner weekStart={plan.weekStart} date={open.date} {recipes} onswapped={() => { result = null; close() }} />
      <button type="button" class="btn" onclick={() => (swapping = false)}>Tagasi</button>
    {:else}
    <RecipeView recipe={openRecipe} ingredients={data?.ingredients ?? []} />
    <button type="button" class={['btn', 'cook', { primary: open.used === null }]}
      onclick={() => toggle(open.date, open.used === null)}>
      {open.used === null ? 'Märgi tehtuks' : 'Võta tagasi'}
    </button>
    <p class="muted small">
      {open.used === null ? 'Ained võetakse kapist maha.' : 'Tehtud. Tagasivõtmine paneb ained kappi tagasi.'}
    </p>
    {#if open.used === null}
      <button type="button" class="btn" onclick={() => (swapping = true)}>Vaheta õhtusöök</button>
    {/if}
    <p class="error small" role="status">{error}</p>
    {/if}
  </Sheet>
{/if}

<style>
  .dinners { list-style: none; padding: 0; display: grid; gap: 8px; }
  .dinner { display: flex; align-items: center; gap: 8px; padding-right: 12px; background: var(--surface); border-radius: 20px; }
  .open { flex: 1; min-width: 0; display: flex; align-items: center; gap: 12px; padding: 12px 0 12px 12px; text-align: left; }
  .art { flex: none; width: 76px; }
  .text { min-width: 0; display: grid; gap: 2px; }
  .dish { font-size: 18px; font-weight: 600; line-height: 1.25; overflow-wrap: anywhere; }
  .done .art { opacity: 0.45; }
  .done .dish { color: var(--muted); }
  .today { color: var(--accent); }
  .check {
    flex: none;
    display: grid;
    place-items: center;
    width: 52px;
    height: 52px;
    border-radius: 50%;
    border: 2px solid var(--line);
    color: var(--muted);
  }
  .check[aria-pressed='true'] { background: var(--accent); border-color: var(--accent); color: var(--on-accent); }
  dl { margin: 16px 0 8px; }
  dl div { display: flex; justify-content: space-between; align-items: baseline; gap: 12px; padding: 3px 0; }
  dt { color: var(--muted); }
  .total { font: 600 34px/1 var(--display); }
  .shortfall { font-weight: 650; margin: 4px 0; }
  .nearest { margin: 4px 0 0; padding-left: 20px; }
  .build { margin-top: 16px; }
  .cook { margin: 20px 0 8px; }
  .confirm { display: grid; gap: 10px; margin-top: 16px; padding: 18px; background: var(--surface); border-radius: var(--radius); }
  section { margin-top: 24px; padding: 20px; background: var(--surface); border-radius: 20px; display: grid; justify-items: start; gap: 8px; }
  summary { min-height: 48px; padding: 12px 0; cursor: pointer; }
  details { justify-self: stretch; }
  details ul { list-style: none; padding: 0; }
  details li { display: grid; padding: 6px 0; }
  .check[aria-pressed='false'] svg { opacity: 0.3; }
</style>
