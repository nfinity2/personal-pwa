import { addDays, daysBetween, localDate, weekday } from './dates'
import type { AppDb } from './db/db'
import type { Ingredient, PantryItem, ShoppingItem, Store, WeekPlan } from './db/schema'
import { getSettings } from './db/settings'
import { addEntry, dinnerEntryId, dropEntry } from './eating'
import { newId } from './id'
import { readPantry, savePantry, stock, take } from './pantry'
import { planDinners, type PlannerResult } from './planner/planner'
import { InputError } from './inputError'
import { toPurchase } from './purchase'

/** Coffee milk is bought as this ingredient, so it must not be deleted. */
export const COFFEE_MILK_ID = 'piim'

const FRESH_DAYS = 4

/** True when a fresh ingredient has been at home long enough to need a check. */
export const needsFreshnessCheck = (item: PantryItem, ingredient: Ingredient, today: string): boolean =>
  ingredient.fresh && daysBetween(item.updated, today) > FRESH_DAYS

export const mondayOf = (date: string): string => addDays(date, 1 - weekday(date))

/**
 * Dates to plan: the rest of this week's Mon-Thu, or next week from Friday on
 * and when this week's dinners are already cooked.
 */
export function planDates(today: string, dinners: number, cooked: string[]) {
  const thisWeek = mondayOf(today)
  const open = [0, 1, 2, 3]
    .map((i) => addDays(thisWeek, i))
    .filter((d) => d >= today && !cooked.includes(d))
  const count = Math.min(open.length, dinners - cooked.filter((d) => mondayOf(d) === thisWeek).length)
  if (count > 0) return { weekStart: thisWeek, dates: open.slice(0, count) }
  const weekStart = addDays(thisWeek, 7)
  return { weekStart, dates: Array.from({ length: dinners }, (_, i) => addDays(weekStart, i)) }
}

/** The plan to show: this week's or next week's, whichever is later. */
export async function loadPlan(db: AppDb, today: string): Promise<WeekPlan | null> {
  return (await db.plans.where('weekStart').aboveOrEqual(mondayOf(today)).last()) ?? null
}

/**
 * Plans dinners, stores the plan and replaces the plan's part of the shopping
 * list. Changes nothing when there is no valid plan.
 */
export function createPlan(db: AppDb, today = localDate()): Promise<PlannerResult> {
  const tables = [db.settings, db.recipes, db.ingredients, db.packages, db.pantry, db.plans, db.shopping, db.purchases]
  return db.transaction('rw', tables, async () => {
    const settings = await getSettings(db)
    const ingredients = await db.ingredients.toArray()
    const shopping = await db.shopping.toArray()
    const pantry = new Map((await db.pantry.toArray()).map((p) => [p.ingredientId, { ...p }]))

    const thisWeek = await db.plans.get(mondayOf(today))
    const cookedNow = thisWeek?.dinners.filter((d) => d.used) ?? []
    const { weekStart, dates } = planDates(today, settings.dinners, cookedNow.map((d) => d.date))

    // Ticked items are bought even if the user has not finished the shopping.
    const bought = shopping.filter((i) => i.checked && i.source === 'plan')
    for (const item of bought) stock(pantry, item, today)

    // Nobody logs coffee, so take a past week's coffee milk out when a new week starts.
    const past = await db.plans.where('weekStart').below(weekStart).filter((p) => !p.coffeeMilkSettled).toArray()
    for (const plan of past) take(pantry, { ingredientId: COFFEE_MILK_ID, amount: plan.coffeeMilkMl })

    const result = planDinners({
      store: settings.store,
      dinners: dates.length,
      minKcal: settings.minDinnerKcal,
      avoid: settings.avoidIngredients,
      budgetCents: settings.budgetCents,
      recipes: await db.recipes.toArray(),
      ingredients,
      packages: await db.packages.toArray(),
      pantry: Object.fromEntries([...pantry.values()].map((p) => [p.ingredientId, p.amount])),
      coffeeMilk: settings.coffeeMilk
        ? { ingredientId: COFFEE_MILK_ID, amount: settings.coffeeMilkMl }
        : null,
    })
    if (!result.plan) return result

    await savePantry(db, pantry)
    await db.plans.bulkPut(past.map((p) => ({ ...p, coffeeMilkSettled: true })))
    await db.plans.put({
      weekStart,
      createdAt: new Date().toISOString(),
      store: settings.store,
      budgetCents: settings.budgetCents,
      totalCents: result.plan.totalCents,
      coffeeMilkMl: settings.coffeeMilk ? settings.coffeeMilkMl : 0,
      coffeeMilkSettled: !settings.coffeeMilk,
      dinners: [
        ...(weekStart === thisWeek?.weekStart ? cookedNow : []),
        ...dates.map((date, i) => ({ date, recipeId: result.plan.recipeIds[i]!, used: null })),
      ].sort((a, b) => (a.date < b.date ? -1 : 1)),
    })

    await bank(db, bought, today)
    await replaceList(db, result, settings.store, ingredients, shopping)
    return result
  })
}

type PlannedResult = PlannerResult & { plan: NonNullable<PlannerResult['plan']> }

/** Replaces the plan's part of the shopping list with what the result needs. */
async function replaceList(
  db: AppDb, result: PlannedResult, store: Store, ingredients: Ingredient[], shopping: ShoppingItem[],
): Promise<void> {
  const names = new Map(ingredients.map((i) => [i.id, i.name]))
  const items: Omit<ShoppingItem, 'id' | 'checked' | 'source' | 'order'>[] = result.plan.ingredients.flatMap(
    ({ ingredientId, packages }) =>
      packages.map(({ size, count, priceCents, priceDate }) => ({
        name: names.get(ingredientId) ?? ingredientId, ingredientId, size, count, priceCents, priceDate,
      })),
  )
  if (result.unpricedCoffeeMilk) {
    const { ingredientId, amount } = result.unpricedCoffeeMilk
    const known = await db.packages.where('ingredientId').equals(ingredientId)
      .filter((p) => p.store === store).first()
    const size = known?.size ?? amount
    items.push({
      name: names.get(ingredientId) ?? 'Piim', ingredientId, size,
      count: Math.ceil(amount / size), priceCents: null, priceDate: null,
    })
  }
  await db.shopping.bulkDelete(shopping.filter((i) => i.source === 'plan').map((i) => i.id))
  await db.shopping.bulkAdd(
    items.map((item, order) => ({ ...item, id: newId(), checked: false, source: 'plan', order })),
  )
}

/** Notes what ticked goods cost before they leave the list. */
async function bank(db: AppDb, bought: ShoppingItem[], today: string): Promise<void> {
  const purchase = toPurchase(bought, today)
  if (purchase) await db.purchases.add(purchase)
}

// ---- Swapping one dinner ----

const swapTables = (db: AppDb) =>
  [db.settings, db.recipes, db.ingredients, db.packages, db.pantry, db.plans, db.shopping, db.purchases]

/** Everything needed to price the open dinners of a plan with one of them changed. */
async function openSwap(db: AppDb, weekStart: string, date: string, today: string) {
  const plan = await db.plans.get(weekStart)
  const dinner = plan?.dinners.find((d) => d.date === date)
  if (!plan || !dinner || dinner.used) throw new InputError('Seda õhtusööki ei saa enam vahetada.')
  const settings = await getSettings(db)
  const recipes = await db.recipes.toArray()
  const ingredients = await db.ingredients.toArray()
  const packages = await db.packages.toArray()
  const shopping = await db.shopping.toArray()
  const pantry = await readPantry(db)
  const bought = shopping.filter((i) => i.checked && i.source === 'plan')
  for (const item of bought) stock(pantry, item, today)
  const amounts = Object.fromEntries([...pantry.values()].map((p) => [p.ingredientId, p.amount]))
  const open = plan.dinners.filter((d) => !d.used)
  const price = (recipeId: string) =>
    planDinners({
      store: plan.store, dinners: open.length, minKcal: 0, budgetCents: plan.budgetCents,
      recipes, ingredients, packages, pantry: amounts,
      coffeeMilk: plan.coffeeMilkMl && !plan.coffeeMilkSettled
        ? { ingredientId: COFFEE_MILK_ID, amount: plan.coffeeMilkMl } : null,
      fixed: open.map((d) => (d === dinner ? recipeId : d.recipeId)),
    })
  /** Still to pay for the plan as it is now. */
  const unpaid = shopping.filter((i) => i.source === 'plan' && !i.checked)
    .reduce((sum, i) => sum + (i.priceCents ?? 0) * i.count, 0)
  return { plan, dinner, settings, recipes, ingredients, shopping, pantry, bought, open, price, unpaid }
}

export interface SwapOption {
  recipeId: string
  /** Change in what is left to pay. */
  cents: number
  /** Already cooked on another day of the plan. */
  planned: boolean
}

/** Recipes that could replace the dinner, the cheapest first. */
export function swapOptions(db: AppDb, weekStart: string, date: string, today = localDate()): Promise<SwapOption[]> {
  return db.transaction('r', swapTables(db), async () => {
    const { plan, dinner, settings, recipes, price, unpaid } = await openSwap(db, weekStart, date, today)
    const avoid = new Set(settings.avoidIngredients)
    return recipes
      .filter((r) => !r.archived && r.meal === 'dinner' && r.id !== dinner.recipeId && r.kcal >= settings.minDinnerKcal &&
        !r.ingredients.some((a) => avoid.has(a.ingredientId)))
      .flatMap((r): SwapOption[] => {
        const result = price(r.id)
        if (!result.plan) return []
        return [{
          recipeId: r.id, cents: result.plan.totalCents - unpaid,
          planned: plan.dinners.some((d) => d.recipeId === r.id),
        }]
      })
      .sort((a, b) => a.cents - b.cents || (a.recipeId < b.recipeId ? -1 : 1))
  })
}

/** Puts another recipe on the date and renews the shopping list. Other dinners stay. */
export function swapDinner(
  db: AppDb, weekStart: string, date: string, recipeId: string, today = localDate(),
): Promise<void> {
  return db.transaction('rw', swapTables(db), async () => {
    const swap = await openSwap(db, weekStart, date, today)
    const result = swap.price(recipeId)
    if (!result.plan) throw new InputError('Mõnel koostisainel puudub hind.')
    await savePantry(db, swap.pantry)
    await bank(db, swap.bought, today)
    swap.dinner.recipeId = recipeId
    // What was already paid stays in the total.
    swap.plan.totalCents = Math.max(0, swap.plan.totalCents - swap.unpaid) + result.plan.totalCents
    await db.plans.put(swap.plan)
    await replaceList(db, result, swap.plan.store, swap.ingredients, swap.shopping)
  })
}

/** Moves ticked items off the list and their contents into the pantry. */
export function finishShopping(db: AppDb, today = localDate()): Promise<void> {
  return db.transaction('rw', db.shopping, db.pantry, db.purchases, async () => {
    const bought = await db.shopping.filter((i) => i.checked).toArray()
    const pantry = await readPantry(db)
    for (const item of bought) stock(pantry, item, today)
    await savePantry(db, pantry)
    await bank(db, bought, today)
    await db.shopping.bulkDelete(bought.map((i) => i.id))
  })
}

/** Marks a dinner cooked and takes its ingredients from the pantry, or undoes that. */
export function setCooked(db: AppDb, weekStart: string, date: string, cooked: boolean): Promise<void> {
  const tables = [db.plans, db.pantry, db.recipes, db.ingredients, db.shopping, db.purchases, db.eaten, db.dayLogs]
  return db.transaction('rw', tables, async () => {
    const plan = await db.plans.get(weekStart)
    const dinner = plan?.dinners.find((d) => d.date === date)
    if (!plan || !dinner || (dinner.used !== null) === cooked) return
    // Ticked but not yet put away: the dinner may have used it.
    if (cooked) await finishShopping(db)
    const pantry = await readPantry(db)
    if (cooked) {
      const recipe = await db.recipes.get(dinner.recipeId)
      const always = new Set((await db.ingredients.toArray()).filter((i) => i.always).map((i) => i.id))
      dinner.used = (recipe?.ingredients ?? [])
        .filter((a) => !always.has(a.ingredientId))
        .map((a) => take(pantry, a))
        .filter((a) => a.amount > 0)
      if (recipe)
        await addEntry(db, {
          id: dinnerEntryId(date), date, name: recipe.name, kcal: recipe.kcal, protein: recipe.protein,
          used: [], at: new Date().toISOString(),
        })
    } else {
      await dropEntry(db, dinnerEntryId(date))
      for (const { ingredientId, amount } of dinner.used ?? []) {
        const item = pantry.get(ingredientId)
        if (item) item.amount += amount
        else pantry.set(ingredientId, { ingredientId, amount, updated: date })
      }
      dinner.used = null
    }
    await savePantry(db, pantry)
    await db.plans.put(plan)
  })
}

/**
 * Adds a recipe to the day's kcal and takes its ingredients from the pantry.
 * When it is that day's planned dinner, the dinner is marked cooked instead.
 * Returns the entry for `undoEaten`.
 */
export function eatRecipe(db: AppDb, recipeId: string, date = localDate()): Promise<string | null> {
  const tables = [
    db.plans, db.pantry, db.recipes, db.ingredients, db.shopping, db.purchases, db.eaten, db.dayLogs,
  ]
  return db.transaction('rw', tables, async () => {
    const recipe = await db.recipes.get(recipeId)
    if (!recipe) return null
    const plan = await db.plans.get(mondayOf(date))
    if (plan?.dinners.some((d) => d.date === date && d.recipeId === recipeId && !d.used)) {
      await setCooked(db, plan.weekStart, date, true)
      return dinnerEntryId(date)
    }
    const pantry = await readPantry(db)
    const always = new Set((await db.ingredients.toArray()).filter((i) => i.always).map((i) => i.id))
    const used = recipe.ingredients.filter((a) => !always.has(a.ingredientId))
      .map((a) => take(pantry, a)).filter((a) => a.amount > 0)
    await savePantry(db, pantry)
    const id = newId()
    await addEntry(db, {
      id, date, name: recipe.name, kcal: recipe.kcal, protein: recipe.protein, used, at: new Date().toISOString(),
    })
    return id
  })
}

/** Takes an entry off the day and puts back what it took from the pantry. A dinner is no longer cooked then. */
export function undoEaten(db: AppDb, id: string): Promise<void> {
  const tables = [
    db.plans, db.pantry, db.recipes, db.ingredients, db.shopping, db.purchases, db.eaten, db.dayLogs,
  ]
  return db.transaction('rw', tables, async () => {
    const date = (await db.eaten.get(id))?.date
    const plan = date && id === dinnerEntryId(date) ? await db.plans.get(mondayOf(date)) : undefined
    if (date && plan?.dinners.some((d) => d.date === date && d.used)) return setCooked(db, plan.weekStart, date, false)
    const entry = await dropEntry(db, id)
    if (!entry?.used.length) return
    const pantry = await readPantry(db)
    for (const { ingredientId, amount } of entry.used) {
      const item = pantry.get(ingredientId)
      if (item) item.amount += amount
      else pantry.set(ingredientId, { ingredientId, amount, updated: entry.date })
    }
    await savePantry(db, pantry)
  })
}

/** What open dinners and coffee will still take from the pantry and the list. */
export async function reservedAmounts(db: AppDb, today = localDate()): Promise<Map<string, number>> {
  const reserved = new Map<string, number>()
  const add = (id: string, amount: number) => reserved.set(id, (reserved.get(id) ?? 0) + amount)
  const plan = await loadPlan(db, today)
  if (!plan) return reserved
  // A dinner that was skipped on an earlier day no longer needs its food.
  for (const d of plan.dinners.filter((d) => !d.used && d.date >= today))
    for (const a of (await db.recipes.get(d.recipeId))?.ingredients ?? []) add(a.ingredientId, a.amount)
  if (!plan.coffeeMilkSettled) add(COFFEE_MILK_ID, plan.coffeeMilkMl)
  return reserved
}

/** Stores a price with today's date; null clears both. */
export async function savePrice(
  db: AppDb, packageId: string, priceCents: number | null, today = localDate(),
): Promise<void> {
  await db.packages.update(packageId, { priceCents, priceDate: priceCents === null ? null : today })
}
