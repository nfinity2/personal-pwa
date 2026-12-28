import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AppDb } from '../src/lib/db/db'
import { TABLES, type Row } from '../src/lib/db/schema'
import { getSettings } from '../src/lib/db/settings'
import { savePrice } from '../src/lib/food'
import {
  addManualItem, addPackage, createIngredient, deleteIngredient, parsePrice, planReport, removePackage,
  saveRecipe, setPackageSize, setPantryAmount, toDraft,
} from '../src/lib/recipes'

let db: AppDb
beforeEach(() => void (db = new AppDb('recipes-test')))
afterEach(() => db.delete())

const expectValid = async () => {
  for (const [name, info] of Object.entries(TABLES))
    for (const row of await db.table(name).toArray()) expect(info.isValid(row as Row), name).toBe(true)
}
const input = { name: 'Lõhe', unit: 'g' as const, fresh: true, sizes: { rimi: '300', coop: '250' } }

describe('parsePrice', () => {
  it.each([
    ['', null], ['1,25', 125], ['0.89', 89], ['2,', 200], ['0', undefined], ['0,0', undefined],
    ['1,234', undefined], ['-1', undefined], ['abc', undefined],
  ])('%j', (text, cents) => expect(parsePrice(text)).toBe(cents))
})

describe('recipes', () => {
  it('keeps the estimate mark until kcal or protein changes', async () => {
    const draft = toDraft(await db.recipes.get('bolognese'))
    await saveRecipe(db, { ...draft, name: 'Uus nimi' })
    expect((await db.recipes.get('bolognese'))!.estimated).toBe(true)
    await saveRecipe(db, { ...draft, protein: '52' })
    expect((await db.recipes.get('bolognese'))!.estimated).toBe(false)
    await expectValid()
  })

  it('rejects incomplete drafts', async () => {
    const good = { ...toDraft(), name: 'X', kcal: '900', protein: '40', minutes: '10' }
    const rice = { ingredientId: 'riis', amount: '100' }
    for (const bad of [
      { ...good, ingredients: [] },
      { ...good, ingredients: [{ ingredientId: 'maitseained', amount: '1' }] },
      { ...good, ingredients: [{ ingredientId: 'riis', amount: '0' }] },
      { ...good, kcal: '0', ingredients: [rice] },
      { ...good, name: ' ', ingredients: [rice] },
    ])
      await expect(saveRecipe(db, bad)).rejects.toThrow()
    expect(await db.recipes.count()).toBe(12)
    await saveRecipe(db, { ...good, ingredients: [rice] })
    await expectValid()
  })
})

describe('ingredients and packages', () => {
  it('creates one unpriced package per store and deletes only unused ingredients', async () => {
    const id = await createIngredient(db, input)
    const packs = await db.packages.where('ingredientId').equals(id).toArray()
    expect(packs.map((p) => [p.store, p.size, p.priceCents]).sort()).toEqual([
      ['coop', 250, null], ['rimi', 300, null],
    ])
    await expect(createIngredient(db, { ...input, name: 'lõhe' })).rejects.toThrow()
    await expect(deleteIngredient(db, 'riis')).rejects.toThrow()
    await expect(deleteIngredient(db, 'piim')).rejects.toThrow()
    await setPantryAmount(db, id, 100)
    await expectValid()
    await deleteIngredient(db, id)
    expect(await db.packages.where('ingredientId').equals(id).count()).toBe(0)
    expect(await db.pantry.get(id)).toBeUndefined()
  })

  it('clears the price when the size changes', async () => {
    await savePrice(db, 'rimi-riis', 150)
    await setPackageSize(db, 'rimi-riis', '1000')
    expect((await db.packages.get('rimi-riis'))!.priceCents).toBe(150)
    await setPackageSize(db, 'rimi-riis', '800')
    expect(await db.packages.get('rimi-riis')).toMatchObject({ size: 800, priceCents: null, priceDate: null })
    await expect(removePackage(db, 'rimi-riis')).rejects.toThrow()
    await addPackage(db, 'riis', 'rimi', '400')
    await expect(addPackage(db, 'riis', 'rimi', '400')).rejects.toThrow()
    await removePackage(db, 'rimi-riis')
    await expectValid()
  })
})

it('removes a pantry row at zero and adds manual items', async () => {
  await setPantryAmount(db, 'oli', 0)
  expect(await db.pantry.count()).toBe(0)
  await addManualItem(db, ' Leib ', '')
  await addManualItem(db, 'Või', '1,5')
  await expect(addManualItem(db, 'x', '0')).rejects.toThrow()
  expect((await db.shopping.toArray()).map((i) => i.name).sort()).toEqual(['Leib', 'Või'])
  await expectValid()
})

it('reports what is left out without a plan', async () => {
  const report = planReport({
    settings: await getSettings(db),
    recipes: await db.recipes.toArray(),
    ingredients: await db.ingredients.toArray(),
    packages: await db.packages.toArray(),
    pantry: await db.pantry.toArray(),
  })
  expect(report.missingPrices).toHaveLength(12)
  expect(report.unpricedCoffeeMilk).toEqual({ ingredientId: 'piim', amount: 1000 })
})
