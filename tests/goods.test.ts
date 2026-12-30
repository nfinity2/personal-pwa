import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { AppDb } from '../src/lib/db/db'
import { createPlan, savePrice } from '../src/lib/food'
import {
  addPantryText, isAlwaysHome, isWeighed, parsePantryLine, parseReceipt, receiptRequest, removeFromPantry, saveReceipt, saveReceiptPrices, suggestPrices,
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
    expect(parseReceipt('Pood: Coop\nRiis; 1000 g; 1,99; 2\nMunad; 10 tk; 2.49 €\nOad; ; 0,99; 456 g\nVigane; 5 g; -')).toEqual({
      store: 'coop',
      lines: [
        { product: 'Riis', size: { amount: 1000, unit: 'g' }, cents: 199, count: 2, listed: true },
        { product: 'Munad', size: { amount: 10, unit: 'tk' }, cents: 249, count: 1, listed: true },
        { product: 'Oad', size: { amount: 1000, unit: 'g' }, cents: 99, count: 0.456, listed: true },
      ],
    })
  })

  it('reads a plain receipt with counts, loose goods, discounts and totals', () => {
    const { store, lines } = parseReceipt(
      'RIMI Eesti\nRiis pikateraline 1kg 1,99 B\nPiim 2,5% 1L 2,58 B\n2 tk x 1,29\nAllahindlus -0,50\nKartul pestud\n1,234 kg x 0,89 1,10 B\nMagus -0,30\nVahesumma 5,67\nKOKKU 5,17\nPangakaart 5,17')
    expect(store).toBe('rimi')
    expect(lines).toEqual([
      { product: 'Riis pikateraline 1kg', size: { amount: 1000, unit: 'g' }, cents: 199, count: 1, listed: false },
      { product: 'Piim 2,5% 1L', size: { amount: 1000, unit: 'ml' }, cents: 129, count: 2, listed: false },
      { product: 'Kartul pestud', size: { amount: 1000, unit: 'g' }, cents: 89, count: 1.234, listed: false },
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

  it('stocks what was bought, takes it off the list and notes the cost once', async () => {
    const day = '2027-01-04'
    const list = (id: string, ingredientId: string, size: number, count: number, checked = false) => db.shopping.add({
      id, name: id, ingredientId, size, count, priceCents: 500, priceDate: day, checked, source: 'plan', order: 0,
    })
    await list('a', 'riis', 1000, 2, true)
    await list('b', 'hakkliha', 500, 1)
    await list('c', 'munad', 10, 1)
    await db.pantry.put({ ingredientId: 'riis', amount: 300, updated: '2026-12-01' })
    const item = { name: '', unit: 'g' as const }
    const done = await saveReceipt(db, 'coop', [
      { ...item, ingredientId: 'riis', size: 1000, cents: 200, stock: 1000, paid: 200 },
      { ...item, ingredientId: 'hakkliha', size: 1000, cents: 800, stock: 456, paid: 364.8 },
      { ...item, ingredientId: 'pasta', size: 500, cents: 100, stock: 0, paid: 100 },
      { ingredientId: null, name: 'Leib', unit: 'tk', size: 1, cents: 150, stock: 2, paid: 300 },
    ], day)
    expect(done).toEqual({ prices: 3, stocked: 3 })
    const leib = await db.ingredients.filter((i) => i.name === 'Leib').first()
    expect(await db.pantry.get('riis')).toEqual({ ingredientId: 'riis', amount: 1300, updated: day })
    expect([(await db.pantry.get('hakkliha'))!.amount, (await db.pantry.get(leib!.id))!.amount]).toEqual([456, 2])
    expect(await db.pantry.get('pasta')).toBeUndefined()
    // One bag of rice is still missing; 456 g of a 500 g pack is enough.
    expect((await db.shopping.toArray()).map((i) => [i.id, i.count, i.checked])).toEqual([['a', 1, false], ['c', 1, false]])
    // 2,00 + 0,456 x 8,00 + 2 x 1,50
    expect((await db.purchases.toArray()).map((p) => p.cents)).toEqual([865])
    expect((await db.packages.get('coop-riis'))!.priceCents).toBe(200)
  })

  it('knows that salt is always at home', async () => {
    const all = await db.ingredients.toArray()
    expect(['Sool', 'Jodeeritud sool 1 kg', 'Soolapähklid'].map((p) => isAlwaysHome(p, all))).toEqual([true, true, false])
  })

  it('takes ticked goods off the list first', async () => {
    const row = { name: 'Piim', ingredientId: 'piim', size: 1000, count: 1, priceCents: null, priceDate: null }
    await db.shopping.bulkAdd([
      { ...row, id: 'plan', checked: false, source: 'plan', order: 0 },
      { ...row, id: 'own', checked: true, source: 'manual', order: 1 },
    ])
    await saveReceipt(db, 'rimi', [
      { ingredientId: 'piim', name: '', unit: 'ml', size: 1000, cents: 99, stock: 1000, paid: 99 },
    ])
    expect((await db.shopping.toArray()).map((i) => i.id)).toEqual(['plan'])
  })

  it('does not take a kilogram price for the price of a piece, nor a pie for cheese', async () => {
    const { lines } = parseReceipt([
      'Banaan; 1000 g; 1,29; 0,856', 'Kurk; 300 g; 1,49; 2 pakki', 'Juust-sink pirukas; 150 g; 1,19; 2',
      'Jogurt Maitsestamata; 4 x 125 g; 1,59; 1', 'Lõhe; ; 19,99; 0,856', 'Pirn; ; 1,99; 1 kg',
    ].join('\n'))
    const all = suggestPrices(lines, await db.ingredients.toArray(), await db.packages.toArray(), 'coop')
    expect(all.map((s) => [s.ingredientId, s.packageSize, s.sure, s.count])).toEqual([
      ['banaan', null, false, 0.856], ['kurk', 1, true, 2], ['juust', 150, false, 2],
      ['jogurt', 500, false, 1], [null, null, false, 0.856], [null, null, false, 1],
    ])
    expect(lines.slice(4).every(isWeighed)).toBe(true)
  })

  it('changes nothing when one line cannot be saved', async () => {
    const salt = (await db.ingredients.filter((i) => i.always).first())!
    await expect(saveReceipt(db, 'coop', [
      { ingredientId: 'riis', name: '', unit: 'g', size: 1000, cents: 200, stock: 1000, paid: 200 },
      { ingredientId: null, name: salt.name, unit: 'tk', size: 1, cents: 100, stock: 1, paid: 100 },
    ])).rejects.toThrow('teises ühikus')
    expect(await db.pantry.get('riis')).toBeUndefined()
    expect((await db.packages.get('coop-riis'))!.priceCents).toBeNull()
  })

  it('asks for the known names', async () =>
    expect(receiptRequest(await db.ingredients.toArray())).toContain('Kanafilee'))
})
