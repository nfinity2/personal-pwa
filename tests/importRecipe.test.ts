import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AppDb } from '../src/lib/db/db'
import { TABLES, type Ingredient, type Row } from '../src/lib/db/schema'
import { savePrice } from '../src/lib/food'
import { addPantryText } from '../src/lib/goods'
import {
  matchIngredients, parseRecipe, recipeRequest, saveImported, type ImportDraft, type ImportRow,
} from '../src/lib/importRecipe'

let db: AppDb
let ingredients: Ingredient[]
beforeEach(async () => {
  db = new AppDb('import-test')
  ingredients = await db.ingredients.toArray()
})
afterEach(() => db.delete())

const ANSWER = `Nimi: Kreemjas kanapasta
Toidukord: õhtu
Aeg: 25
Kalorid: 950
Valk: 62
Ained:
Pasta; 120; g
Kanafilee; 200; g
Vahukoor; 100; ml
Sool, pipar, maitseained; 1; g
Sammud:
Keeda pasta.
Prae kana pannil.`

const row = (over: Partial<ImportRow>): ImportRow => ({ name: 'X', ingredientId: null, unit: 'g', amount: '100', said: null, ...over })
const draft = (rows: ImportRow[], over: Partial<ImportDraft> = {}): ImportDraft =>
  ({ name: 'Uus roog', meal: 'dinner', kcal: '950', protein: '62', minutes: '25', steps: 'Keeda.', rows, ...over })

describe('recipeRequest', () => {
  it('has the source, the known names by unit and what to do without a source', () => {
    const text = recipeRequest(ingredients, ' https://example.com/r ')
    expect(text).toContain('Retsept: https://example.com/r\n')
    expect(text).toMatch(/ühikus g: .*Riis/)
    expect(text).toMatch(/ühikus tk: .*Munad/)
    expect(text).toContain('Ei saanud lugeda:')
    expect(recipeRequest(ingredients, '')).toContain('pildil')
  })
})

describe('parseRecipe', () => {
  it('reads the requested format', () => {
    expect(parseRecipe(ANSWER)).toEqual({
      name: 'Kreemjas kanapasta', meal: 'dinner', minutes: 25, kcal: 950, protein: 62,
      ingredients: [
        { name: 'Pasta', amount: 120, unit: 'g' }, { name: 'Kanafilee', amount: 200, unit: 'g' },
        { name: 'Vahukoor', amount: 100, unit: 'ml' }, { name: 'Sool, pipar, maitseained', amount: 1, unit: 'g' },
      ],
      steps: ['Keeda pasta.', 'Prae kana pannil.'],
    })
  })

  it('copes with markdown, step numbers, spacing and chatter', () => {
    const recipe = parseRecipe(
      'Siin on retsept!\r\n```text\r\n**Nimi:** Pannkoogid\r\n- **Toidukord**: Hommik\r\n* Aeg: 1 h 10 min\r\nKalorid: ~1 050 kcal\r\nValk: 40,6 g\r\n\r\n### Ained:\r\n- Jahu; 0,25 kg; \r\n* Piim; 0.5; l\r\n1. Munad; 2 tk\r\nKeev vesi; 100; ml\r\n\r\n**Sammud:**\r\n1. Sega 2 minutit.\r\n2) Prae.\r\n10 minutit puhka.\r\n```')
    expect(recipe).toMatchObject({ name: 'Pannkoogid', meal: 'breakfast', minutes: 70, kcal: 1050, protein: 41 })
    expect(recipe.ingredients).toEqual([
      { name: 'Jahu', amount: 250, unit: 'g' }, { name: 'Piim', amount: 500, unit: 'ml' }, { name: 'Munad', amount: 2, unit: 'tk' },
    ])
    expect(recipe.steps).toEqual(['Sega 2 minutit.', 'Prae.', '10 minutit puhka.'])
  })

  it('reads tables, plain lines, spoons and fractions', () => {
    const read = (line: string) => parseRecipe(`Ained:\n${line}`).ingredients[0]
    expect(parseRecipe('Ained:\n| nimi | kogus | ühik |\n|---|---|---|\n| Riis | 90 | g |').ingredients)
      .toEqual([{ name: 'Riis', amount: 90, unit: 'g' }])
    expect(read('Riis 90 g')).toEqual({ name: 'Riis', amount: 90, unit: 'g' })
    expect(read('Toiduõli; 1; sl')).toEqual({ name: 'Toiduõli', amount: 15, unit: 'ml' })
    expect(read('Sidrun; 1/2; tk')).toEqual({ name: 'Sidrun', amount: 1, unit: 'tk' })
    expect(read('Piim; 1½; dl')).toEqual({ name: 'Piim', amount: 150, unit: 'ml' })
    expect(read('Spinat; 1; peotäis')).toEqual({ name: 'Spinat', amount: null, unit: null })
    expect(read('Pipar; maitse järgi;')).toEqual({ name: 'Pipar', amount: null, unit: null })
  })

  it('leaves missing fields empty', () => {
    expect(parseRecipe('Nimi: Riis\nAined:\nRiis; 90; g')).toEqual({
      name: 'Riis', meal: 'dinner', minutes: null, kcal: null, protein: null, steps: [],
      ingredients: [{ name: 'Riis', amount: 90, unit: 'g' }],
    })
  })

  it('explains why there is no recipe', () => {
    expect(() => parseRecipe('**Ei saanud lugeda:** video ei avane.')).toThrow('AI ei saanud retsepti lugeda: video ei avane. Proovi')
    expect(() => parseRecipe('Tere, kuidas saan aidata?')).toThrow('Retsepti ei leidnud')
    expect(() => parseRecipe('')).toThrow('Retsepti ei leidnud')
    expect(() => parseRecipe(recipeRequest(ingredients, 'x'))).toThrow('See on juhis')
  })
})

describe('matchIngredients', () => {
  const match = (name: string, amount: number | null, unit: 'g' | 'ml' | 'tk' | null) =>
    matchIngredients([{ name, amount, unit }], ingredients)[0]!

  it.each([
    ['riis', 90, 'g', 'riis', '90'],
    ['Muna', 2, 'tk', 'munad', '2'],
    ['Punane sibul', 50, 'g', 'sibul', '50'],
    ['Pasta või riis', 90, 'g', 'pasta', '90'],
    ['Soolata või', 10, 'g', 'voi', '10'],
    ['Must pipar', null, null, 'maitseained', '1'],
    ['Suitsupaprika', 5, 'g', 'maitseained', '1'],
    ['Kookospiim', 100, 'ml', null, '100'],
    ['Paprikapasta', 20, 'g', null, '20'],
  ] as const)('%s', (name, amount, unit, id, typed) =>
    expect(match(name, amount, unit)).toMatchObject({ ingredientId: id, amount: typed, said: null }))

  it('asks for the amount when the unit differs', () => {
    expect(match('Sibul', 1, 'tk')).toMatchObject({ ingredientId: 'sibul', unit: 'g', amount: '', said: '1 tk' })
    expect(match('Punane sibul', 1, 'tk')).toMatchObject({ ingredientId: null, unit: 'tk', amount: '1' })
  })

  it('adds up lines of the same ingredient', () => {
    const lines = [
      { name: 'Riis', amount: 50, unit: 'g' as const }, { name: 'riis', amount: 40, unit: 'g' as const },
      { name: 'sool', amount: 1, unit: 'g' as const }, { name: 'Oregano', amount: 1, unit: 'g' as const },
    ]
    expect(matchIngredients(lines, ingredients).map((r) => [r.ingredientId, r.amount])).toEqual([['riis', '90'], ['maitseained', '1']])
  })
})

describe('saveImported', () => {
  it('adds the recipe, the new ingredient and a package per store', async () => {
    await savePrice(db, 'rimi-pasta', 99)
    const recipe = parseRecipe(ANSWER)
    const { id, unpriced } = await saveImported(db, draft(matchIngredients(recipe.ingredients, ingredients)))
    expect(unpriced).toEqual(['Kanafilee', 'Vahukoor'])
    const cream = (await db.ingredients.filter((i) => i.name === 'Vahukoor').first())!
    expect(await db.recipes.get(id)).toMatchObject({
      estimated: true, archived: false,
      ingredients: [
        { ingredientId: 'pasta', amount: 120 }, { ingredientId: 'kanafilee', amount: 200 },
        { ingredientId: cream.id, amount: 100 }, { ingredientId: 'maitseained', amount: 1 },
      ],
    })
    const packs = await db.packages.where('ingredientId').equals(cream.id).toArray()
    expect(packs.map((p) => [p.store, p.size, p.priceCents]).sort()).toEqual([['coop', 500, null], ['rimi', 500, null]])
    for (const name of ['recipes', 'ingredients', 'packages'] as const)
      for (const r of await db.table(name).toArray()) expect(TABLES[name]!.isValid(r as Row), name).toBe(true)
  })

  it('gives packages to goods known only from the pantry and merges rows', async () => {
    await addPantryText(db, 'Leib 1')
    const leib = (await db.ingredients.filter((i) => i.name === 'Leib').first())!
    const { id } = await saveImported(db, draft([
      row({ name: 'Leib', ingredientId: leib.id, unit: 'tk', amount: '1' }), row({ name: 'Leivad', ingredientId: leib.id, unit: 'tk', amount: '2' }),
    ]))
    expect((await db.recipes.get(id))!.ingredients).toEqual([{ ingredientId: leib.id, amount: 3 }])
    expect(await db.packages.where('ingredientId').equals(leib.id).count()).toBe(2)
  })

  it('saves nothing when something is wrong', async () => {
    const count = [await db.recipes.count(), await db.ingredients.count(), await db.packages.count()]
    const fresh = row({ name: 'Vahukoor' })
    for (const bad of [
      draft([fresh], { kcal: '' }), draft([fresh], { name: '' }), draft([]),
      draft([fresh, row({ name: 'Riis', ingredientId: 'riis', amount: '' })]),
      draft([fresh, row({ name: 'Sibul', unit: 'tk' })]),
    ])
      await expect(saveImported(db, bad)).rejects.toThrow()
    expect([await db.recipes.count(), await db.ingredients.count(), await db.packages.count()]).toEqual(count)
  })
})
