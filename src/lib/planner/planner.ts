import type { Ingredient, Package, Recipe, Store } from '../db/schema'
import { CoverTable, type Offer, type OfferCount } from './packages'

export interface PlannerInput {
  store: Store
  dinners: number
  minKcal: number
  /** Null means no budget limit. */
  budgetCents: number | null
  recipes: Recipe[]
  ingredients: Ingredient[]
  packages: Package[]
  /** Amount at home by ingredient id. */
  pantry: Record<string, number>
  /** Null when coffee milk is off. */
  coffeeMilk: { ingredientId: string; amount: number } | null
  /** Recipes with any of these ingredients are never chosen. */
  avoid?: readonly string[]
  /** The dinners are already chosen: only work out the shopping for them. */
  fixed?: readonly string[]
}

export interface Purchase {
  ingredientId: string
  /** Total use in the plan, coffee milk included. */
  needed: number
  fromPantry: number
  packages: OfferCount[]
  costCents: number
  /** Left at home after the whole plan. */
  leftover: number
}

export interface Plan {
  /** Recipe ids in cooking order; repeats are kept apart where possible. */
  recipeIds: string[]
  /** Every ingredient the plan uses, including those fully covered by the pantry. */
  ingredients: Purchase[]
  totalCents: number
}

export interface MissingPrices {
  recipeId: string
  ingredientIds: string[]
}

export interface PlannerReport {
  /** Recipes left out because these ingredients have no price in the store. */
  missingPrices: MissingPrices[]
  /** Recipes left out because they are below the minimum kcal. */
  belowMinKcal: string[]
  /** Recipes left out because of an avoided ingredient. */
  avoided: string[]
  /** Coffee milk to buy that has no price, so it is not in the total. */
  unpricedCoffeeMilk: { ingredientId: string; amount: number } | null
}

export type PlannerResult = PlannerReport &
  (
    | { status: 'ok'; plan: Plan }
    | { status: 'over-budget'; plan: Plan; shortfallCents: number }
    | { status: 'no-plan'; plan: null }
  )

/** Searches every combination of recipes and returns the cheapest valid plan. */
export function planDinners(input: PlannerInput): PlannerResult {
  const { store, minKcal, budgetCents, coffeeMilk, fixed } = input
  const dinners = fixed ? fixed.length : input.dinners
  const avoid = new Set(input.avoid)
  const always = new Set(input.ingredients.filter((i) => i.always).map((i) => i.id))
  const have = (id: string) => input.pantry[id] ?? 0

  const offers = new Map<string, Offer[]>()
  for (const p of input.packages) {
    if (p.store !== store || p.priceCents === null || p.priceDate === null) continue
    const offer = { packageId: p.id, size: p.size, priceCents: p.priceCents, priceDate: p.priceDate }
    offers.set(p.ingredientId, [...(offers.get(p.ingredientId) ?? []), offer])
  }

  // ---- Which recipes can be used ----

  const missingPrices: MissingPrices[] = []
  const belowMinKcal: string[] = []
  const avoided: string[] = []
  const candidates: { recipe: Recipe; needs: [id: string, amount: number][] }[] = []

  for (const recipe of [...input.recipes].sort((a, b) => (a.id < b.id ? -1 : 1))) {
    if (fixed) {
      if (!fixed.includes(recipe.id)) continue
    } else {
      if (recipe.archived || recipe.meal !== 'dinner') continue
      if (recipe.ingredients.some((a) => avoid.has(a.ingredientId))) {
        avoided.push(recipe.id)
        continue
      }
      if (recipe.kcal < minKcal) {
        belowMinKcal.push(recipe.id)
        continue
      }
    }
    const needs = new Map<string, number>()
    for (const { ingredientId, amount } of recipe.ingredients)
      if (!always.has(ingredientId)) needs.set(ingredientId, (needs.get(ingredientId) ?? 0) + amount)
    // An unpriced ingredient is fine as long as the pantry covers it.
    const missing = [...needs].filter(([id, n]) => !offers.has(id) && n > have(id)).map(([id]) => id)
    if (missing.length) missingPrices.push({ recipeId: recipe.id, ingredientIds: missing })
    else candidates.push({ recipe, needs: [...needs] })
  }

  // ---- Exhaustive search over multisets of recipes ----

  const milkAmount = (id: string) => (coffeeMilk?.ingredientId === id ? coffeeMilk.amount : 0)
  const tables = new Map<string, CoverTable>()
  for (const [id, list] of offers) {
    const largest = Math.max(0, ...candidates.flatMap((c) => c.needs.filter(([n]) => n === id).map(([, a]) => a)))
    const maxNeed = Math.ceil(Math.max(0, largest * dinners + milkAmount(id) - have(id)))
    tables.set(id, new CoverTable(list, maxNeed))
  }

  const toBuy = (id: string, demand: number) => Math.ceil(Math.max(0, demand + milkAmount(id) - have(id)))
  const costOf = (id: string, demand: number): number => {
    const table = tables.get(id)
    if (table) return table.costOf(toBuy(id, demand))
    // Unpriced: only the pantry can serve dinners; missing coffee milk is reported.
    return demand > have(id) ? Infinity : 0
  }

  const demand = new Map<string, number>()
  if (coffeeMilk) demand.set(coffeeMilk.ingredientId, 0)
  const picked: number[] = []
  const minDistinct = fixed ? 0 : Math.min(2, dinners)
  let best: { picked: number[]; cost: number; distinct: number; protein: number } | null = null

  function consider() {
    const distinct = new Set(picked).size
    if (distinct < minDistinct) return
    let cost = 0
    for (const [id, amount] of demand) cost += costOf(id, amount)
    if (cost === Infinity || (best && cost > best.cost)) return
    const protein = picked.reduce((sum, i) => sum + candidates[i]!.recipe.protein, 0)
    // At equal cost, prefer more variety, then more protein.
    if (
      !best || cost < best.cost || distinct > best.distinct ||
      (distinct === best.distinct && protein > best.protein)
    )
      best = { picked: [...picked], cost, distinct, protein }
  }

  function search(from: number) {
    if (picked.length === dinners) return consider()
    for (let i = from; i < candidates.length; i++) {
      const { needs } = candidates[i]!
      picked.push(i)
      for (const [id, n] of needs) demand.set(id, (demand.get(id) ?? 0) + n)
      search(i)
      for (const [id, n] of needs) demand.set(id, demand.get(id)! - n)
      picked.pop()
    }
  }
  if (fixed) {
    const indexes = fixed.map((id) => candidates.findIndex((c) => c.recipe.id === id))
    if (!indexes.includes(-1)) {
      picked.push(...indexes)
      for (const i of indexes) for (const [id, n] of candidates[i]!.needs) demand.set(id, (demand.get(id) ?? 0) + n)
      consider()
    }
  } else if (dinners > 0) search(0)

  // ---- Result ----

  const milkShort = (used: number) =>
    coffeeMilk && !offers.has(coffeeMilk.ingredientId) ? toBuy(coffeeMilk.ingredientId, used) : 0
  const found = best as { picked: number[]; cost: number } | null
  if (!found) {
    // Pantry stock without a price can be enough for one dinner but not for the plan.
    for (const { recipe, needs } of candidates) {
      const short = needs.filter(([id, n]) => !offers.has(id) && n * dinners > have(id)).map(([id]) => id)
      if (short.length) missingPrices.push({ recipeId: recipe.id, ingredientIds: short })
    }
    const amount = milkShort(0)
    return {
      status: 'no-plan', plan: null, missingPrices, belowMinKcal, avoided,
      unpricedCoffeeMilk: coffeeMilk && amount ? { ingredientId: coffeeMilk.ingredientId, amount } : null,
    }
  }

  const total = new Map<string, number>()
  if (coffeeMilk) total.set(coffeeMilk.ingredientId, 0)
  for (const i of found.picked)
    for (const [id, n] of candidates[i]!.needs) total.set(id, (total.get(id) ?? 0) + n)

  const ingredients = [...total].map(([id, amount]): Purchase => {
    const needed = amount + milkAmount(id)
    const packages = tables.get(id)?.mixFor(toBuy(id, amount)) ?? []
    const bought = packages.reduce((sum, p) => sum + p.size * p.count, 0)
    return {
      ingredientId: id,
      needed,
      fromPantry: Math.min(needed, have(id)),
      packages,
      costCents: packages.reduce((sum, p) => sum + p.priceCents * p.count, 0),
      leftover: Math.max(0, have(id) + bought - needed),
    }
  })

  const plan: Plan = {
    recipeIds: fixed ? [...fixed] : spread(found.picked.map((i) => candidates[i]!.recipe.id)),
    ingredients,
    totalCents: found.cost,
  }
  const amount = coffeeMilk ? milkShort(total.get(coffeeMilk.ingredientId)!) : 0
  const report: PlannerReport = {
    missingPrices,
    belowMinKcal,
    avoided,
    unpricedCoffeeMilk: coffeeMilk && amount ? { ingredientId: coffeeMilk.ingredientId, amount } : null,
  }
  return budgetCents !== null && plan.totalCents > budgetCents
    ? { status: 'over-budget', plan, shortfallCents: plan.totalCents - budgetCents, ...report }
    : { status: 'ok', plan, ...report }
}

/** Orders dinners so that the same dish is not cooked on consecutive days if avoidable. */
function spread(ids: string[]): string[] {
  const left = new Map<string, number>()
  for (const id of ids) left.set(id, (left.get(id) ?? 0) + 1)
  const out: string[] = []
  while (out.length < ids.length) {
    const options = [...left].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1])
    const [id, n] = options.find(([o]) => o !== out.at(-1)) ?? options[0]!
    out.push(id)
    left.set(id, n - 1)
  }
  return out
}
