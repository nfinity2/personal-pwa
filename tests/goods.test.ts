import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AppDb } from '../src/lib/db/db'
import { createPlan, savePrice } from '../src/lib/food'
import {
  addPantryText, parsePantryLine, parseReceipt, receiptRequest, removeFromPantry, saveReceiptPrices, suggestPrices,
} from '../src/lib/goods'

let db: AppDb
beforeEach(() => void (db = new AppDb('goods-test')))
afterEach(() => db.delete())

describe('pantry text', () => {
  it.each([
    ['Riis 500 g', 'Riis', '500', 'g'],
    ['riis 1,5kg', 'riis', '1,5', 'kg'],
    ['- 2 tk pitsa', 'pitsa', '2', 'tk'],
    ['Pitsa 2', 'Pitsa', '2', null],
    ['Piim 2,5% 1 l', 'Piim 2,5%', '1', 'l'],
    ['Leib', 'Leib', null, null],
  ])('%s', (line, name, amount, unit) => expect(parsePantryLine(line)).toEqual({ name, amount, unit }))

  it('uses known ingredients, creates others and keeps lines it cannot read', async () => {
    const { saved, failed } = await addPantryText(db, 'riis 1,5 kg\nMuna 6\nhapukoor 200 g\nKülmutatud pitsa 2 tk\nLeib\nPasta\nJuust 2 tk\n500', '2027-01-04')
    expect(saved).toEqual(['Riis 1500 g', 'Munad 6 tk', 'Hapukoor 20% 200 g', 'Külmutatud pitsa 2 tk', 'Leib 1 tk'])
    expect(failed.map((f) => f.line)).toEqual(['Pasta', 'Juust 2 tk', '500'])
    expect((await db.pantry.get('riis'))!.amount).toBe(1500)
    await addPantryText(db, 'leib 2', '2027-01-04')
    expect(await db.ingredients.filter((i) => i.name === 'Leib').count()).toBe(1)
  })

  it('forgets a removed note but keeps recipe ingredients, and the planner copes with notes', async () => {
    await addPantryText(db, 'Leib\nRiis 500 g')
    const leib = (await db.ingredients.filter((i) => i.name === 'Leib').first())!
    for (const p of await db.packages.toArray()) await savePrice(db, p.id, 199)
    expect((await createPlan(db, '2027-01-04')).plan).toBeTruthy()
    await removeFromPantry(db, leib.id)
    await removeFromPantry(db, 'riis')
    expect(await db.ingredients.get(leib.id)).toBeUndefined()
    expect(await db.ingredients.get('riis')).toBeDefined()
  })
})

describe('receipts', () => {
  it('reads the requested format', () => {
    expect(parseReceipt('Pood: Coop\nRiis; 1000 g; 1,99\nMunad; 10 tk; 2.49 €\nOad; ; 0,99\nVigane; 5 g; -')).toEqual({
      store: 'coop',
      lines: [
        { product: 'Riis', size: { amount: 1000, unit: 'g' }, cents: 199 },
        { product: 'Munad', size: { amount: 10, unit: 'tk' }, cents: 249 },
        { product: 'Oad', size: null, cents: 99 },
      ],
    })
  })

  it('reads a plain receipt with counts, loose goods, discounts and totals', () => {
    const { store, lines } = parseReceipt(
      'RIMI Eesti\nRiis pikateraline 1kg 1,99 B\nPiim 2,5% 1L 2,58 B\n2 tk x 1,29\nAllahindlus -0,50\nKartul pestud\n1,234 kg x 0,89 1,10 B\nMagus -0,30\nVahesumma 5,67\nKOKKU 5,17\nPangakaart 5,17')
    expect(store).toBe('rimi')
    expect(lines).toEqual([
      { product: 'Riis pikateraline 1kg', size: { amount: 1000, unit: 'g' }, cents: 199 },
      { product: 'Piim 2,5% 1L', size: { amount: 1000, unit: 'ml' }, cents: 129 },
      { product: 'Kartul pestud', size: { amount: 1000, unit: 'g' }, cents: 89 },
    ])
  })

  it('ticks only certain matches', async () => {
    const lines = parseReceipt('Piim 2,5% 1L 1,29\nRiisikook 100g 0,99\nTuunikala; 185 g; 1,49\nMunad L 2,49').lines
    const s = suggestPrices(lines, await db.ingredients.toArray(), await db.packages.toArray(), 'rimi')
    expect(s.map((x) => [x.ingredientId, x.packageSize, x.sure])).toEqual([
      ['piim', 1000, true], [null, null, false], ['tuunikala', 120, false], ['munad', 10, false],
    ])
  })

  it('replaces a guessed size, updates the same size and adds another', async () => {
    const riis = async () => (await db.packages.where('ingredientId').equals('riis').toArray())
      .filter((p) => p.store === 'rimi').map((p) => [p.size, p.priceCents]).sort()
    await saveReceiptPrices(db, 'rimi', [{ ingredientId: 'riis', size: 800, cents: 150 }], '2027-01-04')
    expect(await riis()).toEqual([[800, 150]])
    await saveReceiptPrices(db, 'rimi', [{ ingredientId: 'riis', size: 800, cents: 160 }, { ingredientId: 'riis', size: 500, cents: 99 }], '2027-01-05')
    expect(await riis()).toEqual([[500, 99], [800, 160]])
    expect((await db.packages.get('coop-riis'))!.priceCents).toBeNull()
  })

  it('asks for the known names', async () =>
    expect(receiptRequest(await db.ingredients.toArray())).toContain('Kanafilee'))
})
