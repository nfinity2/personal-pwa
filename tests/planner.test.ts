import { describe, expect, it } from 'vitest'
import type { Ingredient, Package, Recipe } from '../src/lib/db/schema'
import { CoverTable } from '../src/lib/planner/packages'
import { planDinners, type PlannerInput } from '../src/lib/planner/planner'

const ingredient = (id: string, always = false): Ingredient => ({ id, name: id, unit: 'g', always, fresh: false })
const recipe = (id: string, needs: Record<string, number>, over: Partial<Recipe> = {}): Recipe => ({
  id, name: id, meal: 'dinner', kcal: 1000, protein: 50, estimated: true, minutes: 20, steps: '', archived: false,
  ingredients: Object.entries(needs).map(([ingredientId, amount]) => ({ ingredientId, amount })), ...over,
})
let n = 0
const pack = (ingredientId: string, size: number, priceCents: number | null, over: Partial<Package> = {}): Package => ({
  id: `p${n++}`, ingredientId, store: 'rimi', size, priceCents,
  priceDate: priceCents === null ? null : '2027-01-04', ...over,
})
const plan = (over: Partial<PlannerInput>) =>
  planDinners({
    store: 'rimi', dinners: 4, minKcal: 900, budgetCents: null, recipes: [], packages: [], pantry: {},
    coffeeMilk: null, ingredients: ['a', 'b', 'c', 'milk'].map((id) => ingredient(id)), ...over,
  })
const offer = (size: number, priceCents: number) => ({ packageId: `${size}`, size, priceCents, priceDate: '2027-01-04' })
const ab = [recipe('ra', { a: 100 }), recipe('rb', { b: 100 })]

describe('CoverTable', () => {
  it('mixes sizes when that is cheaper than one size', () => {
    const t = new CoverTable([offer(500, 300), offer(200, 150)], 700)
    expect(t.costOf(700)).toBe(450)
    expect(t.mixFor(700).map((p) => [p.size, p.count])).toEqual([[500, 1], [200, 1]])
  })
  it('buys a bigger package when it costs less than the exact one', () => {
    expect(new CoverTable([offer(500, 300), offer(1000, 250)], 500).mixFor(500)[0]!.size).toBe(1000)
  })
  it('matches brute force', () => {
    const offers = [offer(3, 7), offer(5, 11), offer(8, 15)]
    const t = new CoverTable(offers, 40)
    for (let need = 0; need <= 40; need++) {
      let best = Infinity
      for (let x = 0; x <= 14; x++) for (let y = 0; y <= 8; y++) for (let z = 0; z <= 5; z++)
        if (x * 3 + y * 5 + z * 8 >= need) best = Math.min(best, x * 7 + y * 11 + z * 15)
      expect(t.costOf(need)).toBe(best)
      expect(t.mixFor(need).reduce((s, p) => s + p.priceCents * p.count, 0)).toBe(best)
    }
  })
})

describe('planDinners', () => {
  it('buys whole packages and reports leftovers', () => {
    const r = plan({ recipes: ab, dinners: 2, packages: [pack('a', 500, 200), pack('b', 150, 100)] })
    expect(r.status).toBe('ok')
    expect(r.plan!.totalCents).toBe(300)
    expect(r.plan!.ingredients.find((i) => i.ingredientId === 'a')).toMatchObject({ needed: 100, leftover: 400, costCents: 200 })
  })

  it('shares one package between recipes instead of buying separate ones', () => {
    // On its own rc is cheapest with rb, but ra and rb share the package of a.
    const recipes = [recipe('ra', { a: 250 }), recipe('rb', { a: 250, b: 10 }), recipe('rc', { c: 100 })]
    const r = plan({ recipes, dinners: 2, packages: [pack('a', 500, 400), pack('b', 100, 50), pack('c', 100, 300)] })
    expect([...r.plan!.recipeIds].sort()).toEqual(['ra', 'rb'])
    expect(r.plan!.totalCents).toBe(450)
  })

  it('uses at least two different dishes even when one is cheapest', () => {
    const r = plan({ recipes: ab, packages: [pack('a', 100, 10), pack('b', 100, 500)] })
    expect(r.plan!.recipeIds.filter((x) => x === 'rb')).toHaveLength(1)
    expect(r.plan!.totalCents).toBe(530)
    expect(plan({ recipes: [ab[0]!], packages: [pack('a', 100, 10)] }).status).toBe('no-plan')
  })

  it('allows a single dish when only one dinner is left', () => {
    expect(plan({ recipes: ab, dinners: 1, packages: [pack('a', 100, 10)] }).plan!.recipeIds).toEqual(['ra'])
  })

  it('subtracts the pantry', () => {
    const r = plan({ recipes: ab, dinners: 2, pantry: { a: 100 }, packages: [pack('a', 100, 10), pack('b', 100, 20)] })
    expect(r.plan!.totalCents).toBe(20)
    expect(r.plan!.ingredients.find((i) => i.ingredientId === 'a')).toMatchObject({ fromPantry: 100, packages: [], leftover: 0 })
  })

  it('excludes low-kcal and archived recipes', () => {
    const recipes = [...ab, recipe('low', { a: 1 }, { kcal: 899 }), recipe('old', { a: 1 }, { archived: true })]
    const r = plan({ recipes, packages: [pack('a', 100, 10), pack('b', 100, 10)] })
    expect(r.belowMinKcal).toEqual(['low'])
    expect(new Set(r.plan!.recipeIds)).toEqual(new Set(['ra', 'rb']))
  })

  it('excludes unpriced recipes and lists the prices that are missing', () => {
    const recipes = [...ab, recipe('rc', { a: 1, c: 5 })]
    const packages = [pack('a', 100, 10), pack('b', 100, 10), pack('c', 5, null), pack('c', 5, 1, { store: 'coop' })]
    const r = plan({ recipes, packages })
    expect(r.missingPrices).toEqual([{ recipeId: 'rc', ingredientIds: ['c'] }])
    expect(r.plan!.recipeIds).not.toContain('rc')
  })

  it('uses unpriced pantry goods, but never more than there is', () => {
    const r = plan({ recipes: ab, pantry: { a: 200 }, packages: [pack('b', 100, 900)] })
    expect(r.plan!.recipeIds.filter((x) => x === 'ra')).toHaveLength(2)
    expect(r.plan!.totalCents).toBe(1800)
  })

  it('names a price that is missing because the pantry runs out', () => {
    const r = plan({ recipes: ab, pantry: { a: 100, b: 100 } })
    expect(r.status).toBe('no-plan')
    expect(r.missingPrices.flatMap((m) => m.ingredientIds)).toEqual(['a', 'b'])
  })

  it('reports the exact shortfall together with the cheapest plan', () => {
    const packages = [pack('a', 100, 199), pack('b', 100, 250)]
    const total = 3 * 199 + 250
    expect(plan({ recipes: ab, packages, budgetCents: total - 1 })).toMatchObject({ status: 'over-budget', shortfallCents: 1, plan: { totalCents: total } })
    expect(plan({ recipes: ab, packages, budgetCents: total }).status).toBe('ok')
  })

  it('pools coffee milk with recipe milk', () => {
    const recipes = [recipe('ra', { milk: 100 }), recipe('rb', { milk: 200 })]
    const coffeeMilk = { ingredientId: 'milk', amount: 700 }
    const r = plan({ recipes, dinners: 2, coffeeMilk, packages: [pack('milk', 1000, 99)] })
    expect(r.plan!.totalCents).toBe(99)
    expect(r.plan!.ingredients[0]).toMatchObject({ needed: 1000, leftover: 0 })
  })

  it('buys coffee milk even if no dinner uses milk', () => {
    const packages = [pack('a', 100, 10), pack('b', 100, 10), pack('milk', 1000, 99)]
    expect(plan({ recipes: ab, packages, coffeeMilk: { ingredientId: 'milk', amount: 1000 } }).plan!.totalCents).toBe(139)
  })

  it('still plans when coffee milk has no price, and says so', () => {
    const packages = [pack('a', 100, 10), pack('b', 100, 10)]
    const r = plan({ recipes: ab, packages, pantry: { milk: 300 }, coffeeMilk: { ingredientId: 'milk', amount: 1000 } })
    expect(r.status).toBe('ok')
    expect(r.unpricedCoffeeMilk).toEqual({ ingredientId: 'milk', amount: 700 })
  })

  it('ignores ingredients that are always at home', () => {
    const r = plan({
      recipes: [recipe('ra', { a: 100, salt: 5 }), recipe('rb', { b: 100, salt: 5 })],
      ingredients: [ingredient('a'), ingredient('b'), ingredient('salt', true)],
      packages: [pack('a', 100, 10), pack('b', 100, 10)],
    })
    expect(r.missingPrices).toEqual([])
    expect(r.plan!.ingredients.map((i) => i.ingredientId)).not.toContain('salt')
  })

  it('keeps repeats apart', () => {
    const { recipeIds } = plan({ recipes: ab, packages: [pack('a', 100, 10), pack('b', 200, 11)] }).plan!
    expect(recipeIds[0]).not.toBe(recipeIds[1])
    expect(recipeIds[2]).not.toBe(recipeIds[3])
  })

  it('finds the true optimum on random inputs', () => {
    let state = 7
    const rnd = (max: number) => (state = (state * 48271) % 2147483647) % max
    for (let round = 0; round < 25; round++) {
      const ids = ['a', 'b', 'c']
      const recipes = [0, 1, 2, 3].map((i) => recipe(`r${i}`, { [ids[rnd(3)]!]: 50 + rnd(300), [ids[rnd(3)]!]: 50 + rnd(300) }))
      const prices = Object.fromEntries(ids.map((id) => [id, { size: 100 + rnd(400), cents: 50 + rnd(400) }]))
      const pantry = { a: rnd(300) }
      let best = Infinity
      // Ordered tuples: a different enumeration than the planner uses.
      for (let k = 0; k < 64; k++) {
        const pick = [k % 4, (k >> 2) % 4, (k >> 4) % 4].map((i) => recipes[i]!)
        if (new Set(pick).size < 2) continue
        let cost = 0
        for (const id of ids) {
          const need = pick.flatMap((r) => r.ingredients).filter((x) => x.ingredientId === id).reduce((s, x) => s + x.amount, 0)
          const short = Math.max(0, need - (id === 'a' ? pantry.a : 0))
          cost += Math.ceil(short / prices[id]!.size) * prices[id]!.cents
        }
        best = Math.min(best, cost)
      }
      const r = plan({ recipes, dinners: 3, pantry, packages: ids.map((id) => pack(id, prices[id]!.size, prices[id]!.cents)) })
      expect(r.plan!.totalCents).toBe(best)
      expect(r.plan!.ingredients.reduce((s, i) => s + i.costCents, 0)).toBe(best)
    }
  })
})
