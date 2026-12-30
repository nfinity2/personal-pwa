import 'fake-indexeddb/auto'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createBackup, parseBackup } from '../src/lib/db/backup'
import { AppDb } from '../src/lib/db/db'
import { isTypical } from '../src/lib/typicalPrices'
import { updateSettings } from '../src/lib/db/settings'
import { createPlan, finishShopping, loadPlan, planDates, savePrice, setCooked } from '../src/lib/food'

const MON = '2027-01-04'
let db: AppDb
beforeEach(() => void (db = new AppDb('food-test')))
afterEach(() => db.delete())

const priceAll = async (cents = 200) => {
  for (const p of await db.packages.toArray()) await savePrice(db, p.id, cents, MON)
}
const buyAll = async () => {
  await db.shopping.toCollection().modify({ checked: true })
  await finishShopping(db, MON)
}
const pantry = async () => Object.fromEntries((await db.pantry.toArray()).map((p) => [p.ingredientId, p.amount]))

describe('planDates', () => {
  it.each([
    [MON, 4, [], MON, 4],
    ['2027-01-06', 4, [], MON, 2],
    ['2027-01-06', 3, [MON, '2027-01-05'], MON, 1],
    ['2027-01-07', 4, ['2027-01-07'], '2027-01-11', 4],
    ['2027-01-08', 4, [], '2027-01-11', 4],
    ['2027-01-10', 2, [], '2027-01-11', 2],
  ])('%s with %i dinners', (today, dinners, cooked, weekStart, count) => {
    const r = planDates(today, dinners, cooked)
    expect([r.weekStart, r.dates.length]).toEqual([weekStart, count])
  })
})

describe('plan to pantry', () => {
  it('plans with approximate prices, marks them on the list and never saves them', async () => {
    const r = await createPlan(db, MON)
    expect(r.status).toBe('ok')
    const list = await db.shopping.toArray()
    expect(list.length).toBeGreaterThan(0)
    expect(list.every(isTypical)).toBe(true)
    expect(await db.packages.filter((p) => p.priceCents !== null).count()).toBe(0)
  })

  it('changes nothing without prices and lists every missing recipe', async () => {
    await db.packages.clear()
    const r = await createPlan(db, MON)
    expect(r.status).toBe('no-plan')
    expect(r.missingPrices).toHaveLength(30)
    expect(await db.plans.count()).toBe(0)
    expect(await db.shopping.count()).toBe(0)
  })

  it('stocks what was bought and ends with the predicted leftovers', async () => {
    await priceAll()
    const r = await createPlan(db, MON)
    const total = (await db.shopping.toArray()).reduce((s, i) => s + i.priceCents! * i.count, 0)
    expect(total).toBe(r.plan!.totalCents)
    await buyAll()
    expect(await db.shopping.count()).toBe(0)

    const plan = (await loadPlan(db, MON))!
    for (const d of plan.dinners) await setCooked(db, plan.weekStart, d.date, true)
    const left = await pantry()
    for (const i of r.plan!.ingredients)
      // Coffee milk stays in the pantry until the next week starts.
      expect(left[i.ingredientId] ?? 0).toBe(i.leftover + (i.ingredientId === 'piim' ? 1000 : 0))
    expect(parseBackup(JSON.stringify(await createBackup(db))).tables.plans).toHaveLength(1)
  })

  it('undoing a cooked dinner restores the pantry, and double taps are harmless', async () => {
    await priceAll()
    await createPlan(db, MON)
    await buyAll()
    const before = await pantry()
    await Promise.all([setCooked(db, MON, MON, true), setCooked(db, MON, MON, true)])
    expect(await pantry()).not.toEqual(before)
    await setCooked(db, MON, MON, false)
    expect(await pantry()).toEqual(before)
  })

  it('replanning buys nothing new when everything is at home', async () => {
    await priceAll()
    await createPlan(db, MON)
    await db.shopping.toCollection().modify({ checked: true })
    const again = await createPlan(db, MON)
    expect(again.plan!.totalCents).toBe(0)
    expect(await db.shopping.count()).toBe(0)
  })

  it('keeps cooked dinners and manual items when replanning', async () => {
    await priceAll()
    await db.shopping.add({
      id: 'm', name: 'Hambapasta', ingredientId: null, size: null, count: 1, priceCents: null,
      priceDate: null, checked: false, source: 'manual', order: 0,
    })
    await createPlan(db, MON)
    const cooked = (await loadPlan(db, MON))!.dinners[0]!.recipeId
    await setCooked(db, MON, MON, true)
    await createPlan(db, '2027-01-05')
    const plan = (await loadPlan(db, MON))!
    expect(plan.dinners).toHaveLength(4)
    expect(plan.dinners[0]).toMatchObject({ date: MON, recipeId: cooked })
    expect(await db.shopping.get('m')).toBeDefined()
  })

  it('takes last week\'s coffee milk out once, so new milk is bought', async () => {
    await priceAll()
    await db.recipes.update('kanakaste', { archived: true })
    await createPlan(db, MON)
    await buyAll()
    expect((await pantry()).piim).toBe(1000)
    for (let i = 0; i < 2; i++) {
      await createPlan(db, '2027-01-08')
      const milk = (await db.shopping.toArray()).filter((x) => x.ingredientId === 'piim')
      expect(milk.map((x) => x.count)).toEqual([1])
    }
  })

  it('lists unpriced coffee milk without adding it to the total', async () => {
    await priceAll()
    await db.packages.where('ingredientId').equals('piim').delete()
    const r = await createPlan(db, MON)
    const milk = (await db.shopping.toArray()).find((x) => x.ingredientId === 'piim')
    expect(milk).toMatchObject({ size: 1000, count: 1, priceCents: null })
    expect(r.status).toBe('ok')
  })

  it('respects store and budget settings', async () => {
    await priceAll()
    await updateSettings(db, { store: 'coop', budgetCents: 100, coffeeMilk: false })
    const r = await createPlan(db, MON)
    expect(r.status === 'over-budget' && r.shortfallCents).toBe(r.plan!.totalCents - 100)
    expect((await loadPlan(db, MON))!.store).toBe('coop')
    expect((await db.shopping.toArray()).some((x) => x.ingredientId === 'piim')).toBe(false)
  })
})
