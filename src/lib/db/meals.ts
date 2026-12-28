import { localName } from './names'
import type { Ingredient, Package, Recipe, Row } from './schema'
import { seedRows } from './seed'

interface FoodTables {
  ingredients: Row[]
  packages: Row[]
  recipes: Row[]
}

/**
 * Version 5 gave recipes a meal and added breakfasts, snacks and lighter
 * dinners. Every older recipe was a dinner. Rows the user has are never changed
 * otherwise, and an ingredient of theirs with the same name is used as it is.
 */
export function addMeals(old: FoodTables): FoodTables {
  const seeds = seedRows() as unknown as { ingredients: Ingredient[]; packages: Package[]; recipes: Recipe[] }
  const recipes = old.recipes.map((r) => ({ ...r, meal: r.meal ?? 'dinner' }) as Row)
  const known = new Set(recipes.map((r) => r.id))
  // An old dinner that is missing was never there to begin with.
  const added = seeds.recipes.filter((r) => !known.has(r.id) && NEW_RECIPES.has(r.id))

  const ingredients = [...old.ingredients]
  const packages = [...old.packages]
  const ids = new Map<string, string>()
  for (const id of new Set(added.flatMap((r) => r.ingredients.map((a) => a.ingredientId)))) {
    const seed = seeds.ingredients.find((i) => i.id === id)!
    const own = ingredients.find((i) => i.id === id) ??
      ingredients.find((i) => typeof i.name === 'string' && localName(i.name) === localName(seed.name) && i.unit === seed.unit)
    ids.set(id, own ? (own.id as string) : id)
    if (!own) ingredients.push(seed as unknown as Row)
    const target = ids.get(id)!
    for (const pack of seeds.packages.filter((p) => p.ingredientId === id))
      if (!packages.some((p) => p.id === pack.id || (p.ingredientId === target && p.store === pack.store)))
        packages.push({ ...pack, ingredientId: target })
  }
  for (const r of added)
    recipes.push({ ...r, ingredients: r.ingredients.map((a) => ({ ...a, ingredientId: ids.get(a.ingredientId)! })) } as unknown as Row)
  return { ingredients, packages, recipes }
}

const NEW_RECIPES: ReadonlySet<string> = new Set([
  'kohupiimakauss', 'munapuder', 'kaerapuder', 'juustuomlett', 'suurpuder',
  'laatsesupp', 'kana-kapsapann', 'kana-riis', 'tomati-tuunikala',
  'jogurt-oun', 'munad-porgand', 'pahklileivad', 'juustuleivad', 'kulmkaer',
])
