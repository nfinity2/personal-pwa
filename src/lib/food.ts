import { addDays, daysBetween, localDate, weekday } from './dates'
import type { AppDb } from './db/db'
import type { Amount, Ingredient, PantryItem, ShoppingItem, WeekPlan } from './db/schema'
import { getSettings } from './db/settings'
import { newId } from './id'
import { planDinners, type PlannerResult } from './planner/planner'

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
  const tables = [db.settings, db.recipes, db.ingredients, db.packages, db.pantry, db.plans, db.shopping]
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
        .filter((p) => p.store === settings.store).first()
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
    return result
  })
}

/** Moves ticked items off the list and their contents into the pantry. */
export function finishShopping(db: AppDb, today = localDate()): Promise<void> {
  return db.transaction('rw', db.shopping, db.pantry, async () => {
    const bought = await db.shopping.filter((i) => i.checked).toArray()
    const pantry = await readPantry(db)
    for (const item of bought) stock(pantry, item, today)
    await savePantry(db, pantry)
    await db.shopping.bulkDelete(bought.map((i) => i.id))
  })
}

/** Marks a dinner cooked and takes its ingredients from the pantry, or undoes that. */
export function setCooked(db: AppDb, weekStart: string, date: string, cooked: boolean): Promise<void> {
  const tables = [db.plans, db.pantry, db.recipes, db.ingredients, db.shopping]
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
    } else {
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

/** Stores a price with today's date; null clears both. */
export async function savePrice(
  db: AppDb, packageId: string, priceCents: number | null, today = localDate(),
): Promise<void> {
  await db.packages.update(packageId, { priceCents, priceDate: priceCents === null ? null : today })
}

// ---- Pantry helpers ----

type Pantry = Map<string, PantryItem>

const readPantry = async (db: AppDb): Promise<Pantry> =>
  new Map((await db.pantry.toArray()).map((p) => [p.ingredientId, p]))

function stock(pantry: Pantry, item: ShoppingItem, today: string): void {
  if (!item.ingredientId || !item.size) return
  const amount = (pantry.get(item.ingredientId)?.amount ?? 0) + item.size * item.count
  pantry.set(item.ingredientId, { ingredientId: item.ingredientId, amount, updated: today })
}

/** Takes up to the wanted amount and returns what was actually taken. */
function take(pantry: Pantry, { ingredientId, amount }: Amount): Amount {
  const item = pantry.get(ingredientId)
  const taken = Math.min(item?.amount ?? 0, amount)
  if (item) item.amount -= taken
  return { ingredientId, amount: taken }
}

async function savePantry(db: AppDb, pantry: Pantry): Promise<void> {
  const rows = [...pantry.values()]
  await db.pantry.bulkPut(rows.filter((p) => p.amount > 0))
  await db.pantry.bulkDelete(rows.filter((p) => p.amount <= 0).map((p) => p.ingredientId))
}
