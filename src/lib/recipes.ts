/** Editing functions and input rules for the food and shopping screens. */
import { readable } from 'svelte/store'
import { localDate } from './dates'
import type { AppDb } from './db/db'
import type {
  Ingredient, Meal, Package, PantryItem, Recipe, Settings, ShoppingItem, Store, Unit,
} from './db/schema'
import { COFFEE_MILK_ID } from './food'
import { newId } from './id'
import { InputError } from './inputError'
import { parseDecimal } from './numbers'
import { planDinners, type PlannerReport } from './planner/planner'

export const STORES: { value: Store; label: string }[] = [
  { value: 'rimi', label: 'Rimi' },
  { value: 'coop', label: 'Coop' },
]
export const storeName = (store: Store): string => STORES.find((s) => s.value === store)!.label

/** Local date, refreshed when the app comes back to the foreground. */
export const today = readable(localDate(), (set) => {
  const update = () => set(localDate())
  update()
  document.addEventListener('visibilitychange', update)
  return () => document.removeEventListener('visibilitychange', update)
})

export { InputError }

/** Runs a write and returns the message to show, or an empty string when it succeeded. */
export async function attempt(write: () => Promise<unknown>): Promise<string> {
  try {
    await write()
    return ''
  } catch (err) {
    if (err instanceof InputError) return err.message
    console.error(err)
    return 'Salvestamine ebaõnnestus.'
  }
}

// ---- Parsing ----

/** A whole number from 0 to 999999, or null. */
export function parseWhole(text: string): number | null {
  const t = text.trim()
  return /^\d{1,6}$/.test(t) ? Number(t) : null
}

/** Cents from euros typed with comma or dot: null when empty, undefined when not a price. */
export function parsePrice(text: string): number | null | undefined {
  if (text.trim() === '') return null
  const euros = parseDecimal(text)
  if (euros === null || euros > 9999) return undefined
  const cents = Math.round(euros * 100)
  return cents > 0 && Math.abs(euros * 100 - cents) < 1e-6 ? cents : undefined
}

/** True while the text can still become a price, so no error is due yet. */
export const isPricePrefix = (text: string): boolean => /^\s*\d{0,4}([.,]\d{0,2})?\s*$/.test(text)

// ---- Recipes ----

export interface RecipeDraft {
  /** Null for a new recipe. */
  id: string | null
  name: string
  meal: Meal
  kcal: string
  protein: string
  minutes: string
  steps: string
  ingredients: { ingredientId: string; amount: string }[]
}

export function toDraft(recipe?: Recipe): RecipeDraft {
  return {
    id: recipe?.id ?? null,
    name: recipe?.name ?? '',
    meal: recipe?.meal ?? 'dinner',
    kcal: recipe ? String(recipe.kcal) : '',
    protein: recipe ? String(recipe.protein) : '',
    minutes: recipe ? String(recipe.minutes) : '',
    steps: recipe?.steps ?? '',
    ingredients: (recipe?.ingredients ?? []).map((a) => ({
      ingredientId: a.ingredientId, amount: String(a.amount),
    })),
  }
}

export function validateRecipe(draft: RecipeDraft, ingredients: Ingredient[]): string[] {
  const always = new Set(ingredients.filter((i) => i.always).map((i) => i.id))
  const errors: string[] = []
  if (!draft.name.trim()) errors.push('Sisesta nimi.')
  if (!parseWhole(draft.kcal)) errors.push('Kalorid peavad olema nullist suurem täisarv.')
  if (parseWhole(draft.protein) === null) errors.push('Sisesta valk täisarvuna.')
  if (parseWhole(draft.minutes) === null) errors.push('Sisesta aeg minutites täisarvuna.')
  if (!draft.ingredients.some((a) => !always.has(a.ingredientId)))
    errors.push('Lisa vähemalt üks koostisaine.')
  if (draft.ingredients.some((a) => !parseWhole(a.amount)))
    errors.push('Kõik kogused peavad olema nullist suuremad täisarvud.')
  return errors
}

export function saveRecipe(db: AppDb, draft: RecipeDraft): Promise<string> {
  return db.transaction('rw', db.recipes, db.ingredients, async () => {
    const errors = validateRecipe(draft, await db.ingredients.toArray())
    if (errors.length) throw new InputError(errors.join(' '))
    const old = draft.id === null ? undefined : await db.recipes.get(draft.id)
    const kcal = parseWhole(draft.kcal)!
    const protein = parseWhole(draft.protein)!
    const recipe: Recipe = {
      id: draft.id ?? newId(),
      name: draft.name.trim(),
      meal: draft.meal,
      kcal,
      protein,
      // Own nutrition values are no longer estimates.
      estimated: old ? old.estimated && old.kcal === kcal && old.protein === protein : false,
      minutes: parseWhole(draft.minutes)!,
      steps: draft.steps.trim(),
      ingredients: draft.ingredients.map((a) => ({
        ingredientId: a.ingredientId, amount: parseWhole(a.amount)!,
      })),
      archived: old?.archived ?? false,
    }
    await db.recipes.put(recipe)
    return recipe.id
  })
}

export async function setArchived(db: AppDb, id: string, archived: boolean): Promise<void> {
  await db.recipes.update(id, { archived })
}

// ---- Ingredients and packages ----

export interface NewIngredient {
  name: string
  unit: Unit
  fresh: boolean
  sizes: Record<Store, string>
}

function requireSize(text: string): number {
  const size = parseWhole(text)
  if (!size) throw new InputError('Pakendi suurus peab olema nullist suurem täisarv.')
  return size
}

const emptyPackage = (ingredientId: string, store: Store, size: number): Package => ({
  id: newId(), ingredientId, store, size, priceCents: null, priceDate: null,
})

export function createIngredient(db: AppDb, input: NewIngredient): Promise<string> {
  return db.transaction('rw', db.ingredients, db.packages, async () => {
    const name = input.name.trim()
    if (!name) throw new InputError('Sisesta koostisaine nimi.')
    const lower = name.toLocaleLowerCase('et')
    if (await db.ingredients.filter((i) => i.name.toLocaleLowerCase('et') === lower).count())
      throw new InputError('Sellise nimega koostisaine on juba olemas.')
    const id = newId()
    const packages = STORES.map((s) => emptyPackage(id, s.value, requireSize(input.sizes[s.value])))
    await db.ingredients.add({ id, name, unit: input.unit, fresh: input.fresh, always: false })
    await db.packages.bulkAdd(packages)
    return id
  })
}

/** Why the ingredient has to stay, or null when it can be deleted. */
export function deleteBlocker(id: string, recipes: Recipe[]): string | null {
  if (id === COFFEE_MILK_ID) return 'Seda kasutatakse kohvipiimana, seega seda kustutada ei saa.'
  const used = recipes.some((r) => r.ingredients.some((a) => a.ingredientId === id))
  return used ? 'Seda kasutab mõni retsept, seega seda kustutada ei saa.' : null
}

export function deleteIngredient(db: AppDb, id: string): Promise<void> {
  const tables = [db.ingredients, db.packages, db.pantry, db.recipes, db.shopping]
  return db.transaction('rw', tables, async () => {
    const blocker = deleteBlocker(id, await db.recipes.toArray())
    if (blocker) throw new InputError(blocker)
    await db.ingredients.delete(id)
    await db.packages.where('ingredientId').equals(id).delete()
    await db.pantry.delete(id)
    // The line stays on the shopping list as free text.
    await db.shopping.filter((i) => i.ingredientId === id).modify({ ingredientId: null, size: null })
  })
}

async function requireNewSize(db: AppDb, ingredientId: string, store: Store, size: number) {
  const same = await db.packages.where('ingredientId').equals(ingredientId)
    .filter((p) => p.store === store && p.size === size).count()
  if (same) throw new InputError('Selline pakend on juba olemas.')
}

export function addPackage(db: AppDb, ingredientId: string, store: Store, text: string): Promise<void> {
  return db.transaction('rw', db.packages, async () => {
    const size = requireSize(text)
    await requireNewSize(db, ingredientId, store, size)
    await db.packages.add(emptyPackage(ingredientId, store, size))
  })
}

/** A new size clears the price, which belonged to the old one. */
export function setPackageSize(db: AppDb, packageId: string, text: string): Promise<void> {
  return db.transaction('rw', db.packages, async () => {
    const size = requireSize(text)
    const pack = await db.packages.get(packageId)
    if (!pack || pack.size === size) return
    await requireNewSize(db, pack.ingredientId, pack.store, size)
    await db.packages.put({ ...pack, size, priceCents: null, priceDate: null })
  })
}

/** The last package of a store stays, so that there is always a row to price. */
export function removePackage(db: AppDb, packageId: string): Promise<void> {
  return db.transaction('rw', db.packages, async () => {
    const pack = await db.packages.get(packageId)
    if (!pack) return
    const count = await db.packages.where('ingredientId').equals(pack.ingredientId)
      .filter((p) => p.store === pack.store).count()
    if (count < 2) throw new InputError('Viimast pakendit ei saa eemaldada.')
    await db.packages.delete(packageId)
  })
}

// ---- Pantry ----

/** Zero removes the row. */
export async function setPantryAmount(
  db: AppDb, ingredientId: string, amount: number, date = localDate(),
): Promise<void> {
  if (!Number.isInteger(amount) || amount < 0) throw new InputError('Kogus peab olema täisarv.')
  if (amount === 0) await db.pantry.delete(ingredientId)
  else await db.pantry.put({ ingredientId, amount, updated: date })
}

// ---- Shopping ----

/** Pantry goods the line stands for; null for anything else. */
export type GoodsLink = Pick<ShoppingItem, 'ingredientId' | 'size'>

export function addManualItem(db: AppDb, name: string, price: string, link?: GoodsLink): Promise<void> {
  return db.transaction('rw', db.shopping, async () => {
    if (!name.trim()) throw new InputError('Sisesta kauba nimi.')
    const priceCents = parsePrice(price)
    if (priceCents === undefined) throw new InputError('Hind peab olema nullist suurem, näiteks 1,25.')
    const order = (await db.shopping.toArray()).reduce((max, i) => Math.max(max, i.order + 1), 0)
    const item: ShoppingItem = {
      id: newId(), name: name.trim(), ingredientId: null, size: null, ...link, count: 1, priceCents,
      priceDate: priceCents === null ? null : localDate(), checked: false, source: 'manual', order,
    }
    await db.shopping.add(item)
  })
}

export async function setChecked(db: AppDb, id: string, checked: boolean): Promise<void> {
  await db.shopping.update(id, { checked })
}

// ---- Plan report ----

export interface ReportInput {
  settings: Settings
  recipes: Recipe[]
  ingredients: Ingredient[]
  packages: Package[]
  pantry: PantryItem[]
}

/** What the planner would leave out right now. With no dinners it skips the search. */
export function planReport({ settings, recipes, ingredients, packages, pantry }: ReportInput): PlannerReport {
  return planDinners({
    store: settings.store,
    dinners: 0,
    minKcal: settings.minDinnerKcal,
    avoid: settings.avoidIngredients,
    budgetCents: settings.budgetCents,
    recipes,
    ingredients,
    packages,
    pantry: Object.fromEntries(pantry.map((p) => [p.ingredientId, p.amount])),
    coffeeMilk: settings.coffeeMilk
      ? { ingredientId: COFFEE_MILK_ID, amount: settings.coffeeMilkMl }
      : null,
  })
}
