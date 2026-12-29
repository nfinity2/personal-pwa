import { localName } from './names'
import type { Ingredient, Package, Recipe, Row } from './schema'
import { seedRows } from './seed'

interface FoodTables {
  ingredients: Row[]
  packages: Row[]
  recipes: Row[]
}

/**
 * Adds the recipes that came with a version, with their ingredients. Rows the
 * user has are not changed, and an ingredient of theirs with the same name is
 * used as it is. Version 5 also gave recipes a meal: older ones were dinners.
 */
export function addRecipes(old: FoodTables, version: 5 | 6): FoodTables {
  const seeds = seedRows() as unknown as { ingredients: Ingredient[]; packages: Package[]; recipes: Recipe[] }
  const recipes = old.recipes.map((r) => ({ ...r, meal: r.meal ?? 'dinner' }) as Row)
  const known = new Set(recipes.map((r) => r.id))
  // An old dinner that is missing was never there to begin with.
  const added = seeds.recipes.filter((r) => !known.has(r.id) && ADDED[version]!.includes(r.id))

  const ingredients = [...old.ingredients]
  const packages = [...old.packages]
  const ids = new Map<string, string>()
  for (const id of new Set(added.flatMap((r) => r.ingredients.map((a) => a.ingredientId)))) {
    const seed = seeds.ingredients.find((i) => i.id === id)!
    const own = ingredients.find((i) => i.id === id) ??
      ingredients.find((i) => typeof i.name === 'string' && localName(i.name) === localName(seed.name) && i.unit === seed.unit)
    ids.set(id, own ? (own.id as string) : id)
    if (!own) {
      // The user may count the same goods in another unit.
      const taken = ingredients.some((i) => typeof i.name === 'string' && localName(i.name) === localName(seed.name))
      ingredients.push({ ...seed, name: taken ? `${seed.name} (${seed.unit})` : seed.name })
    }
    const target = ids.get(id)!
    for (const pack of seeds.packages.filter((p) => p.ingredientId === id))
      if (!packages.some((p) => p.id === pack.id || (p.ingredientId === target && p.store === pack.store)))
        packages.push({ ...pack, ingredientId: target })
  }
  for (const r of added)
    recipes.push({ ...r, ingredients: r.ingredients.map((a) => ({ ...a, ingredientId: ids.get(a.ingredientId)! })) } as unknown as Row)
  return { ingredients, packages, recipes }
}

/** Recipes by the version that added them. */
const ADDED: Record<number, readonly string[]> = {
  5: [
    'kohupiimakauss', 'munapuder', 'kaerapuder', 'juustuomlett', 'suurpuder',
    'laatsesupp', 'kana-kapsapann', 'kana-riis', 'tomati-tuunikala',
    'jogurt-oun', 'munad-porgand', 'pahklileivad', 'juustuleivad', 'kulmkaer',
  ],
  6: [
    'kana-nuudlid', 'sea-tatar', 'viineripasta', 'kuskussikauss', 'kodukotlet', 'raimekartul', 'seenepasta',
    'mehhikoriis', 'hakklihatortilla', 'tatar-kana', 'munakarri', 'singimakaronid', 'laatsebolognese',
    'kikerhernepasta', 'sea-riis', 'hakkliha-nuudlid', 'omlettkartul', 'oa-riis', 'tuunikalariis',
    'kanasupp', 'hernetaoline', 'kartulisalat', 'kana-kuskuss', 'sea-kapsas', 'kikerhernekarri',
    'seeneomlett', 'viinerikapsas', 'raimeleib', 'kana-seened', 'tomatisupp', 'tuunikalasalat', 'kapsasupp',
    'munavokk', 'sea-salat', 'mannapuder', 'sokopuder', 'ounapuder', 'kodujuustuleib', 'singileivad',
    'tortillamuna', 'suurtortilla', 'kohupiimakoogid', 'kaerakoogid', 'keefirikauss', 'jogurtikauss',
    'rammuskauss', 'praemunad', 'kodujuustumuna', 'tatrapuder', 'suurmanna', 'kodujuustuoun',
    'keefirbanaan', 'kurgileib', 'singirullid', 'ounapahkel', 'kakao', 'kohupiimamoos', 'tortillajuust',
    'singitortilla', 'tuunikalaleivad', 'kaerapallid', 'massijook', 'suurleivad', 'munaleib',
    'porgandikikerherned',
  ],
}
