import { expect, it } from 'vitest'
import type { Package } from '../src/lib/db/schema'
import { seedRows } from '../src/lib/db/seed'
import { isTypical, withTypicalPrices } from '../src/lib/typicalPrices'

const pack = (over: Partial<Package>): Package => ({
  id: 'a', ingredientId: 'riis', store: 'rimi', size: 1000, priceCents: null, priceDate: null, ...over,
})
const typical = { riis: [1000, 200, 180] } as const

it('fills missing prices in proportion to the size and marks them', () => {
  const [rimi, coop, other] = withTypicalPrices([
    pack({}), pack({ store: 'coop', size: 500 }), pack({ ingredientId: 'constructor' }),
  ], typical)
  expect([rimi!.priceCents, coop!.priceCents, other!.priceCents]).toEqual([200, 90, null])
  expect([rimi, coop, other].map((p) => isTypical(p!))).toEqual([true, true, false])
})

it('steps aside for an own price in the same store, whatever the size', () => {
  const own = pack({ id: 'b', size: 800, priceCents: 150, priceDate: '2027-01-04' })
  const result = withTypicalPrices([pack({}), own, pack({ id: 'c', store: 'coop' })], typical)
  expect(result.map((p) => p.priceCents)).toEqual([null, 150, 180])
  expect(isTypical(result[1]!)).toBe(false)
})

it('knows a price for all seeded goods except those without a listing', () => {
  const missing = withTypicalPrices(seedRows().packages as unknown as Package[]).filter((p) => p.priceCents === null)
  expect([...new Set(missing.map((p) => p.ingredientId))].sort()).toEqual(['raim', 'seafilee'])
})
