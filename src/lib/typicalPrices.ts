import type { Package, Store } from './db/schema'

/** [package size, Rimi, Coop] in cents. */
export type TypicalPrices = Record<string, readonly [size: number, rimi: number, coop: number]>

/**
 * Stands in for prices the user has not entered. Nothing here is ever saved: the
 * database holds only the user's own prices, and a package with a price but no
 * `priceDate` is an approximate one. An own price in the store wins at once, also
 * for another package size.
 */
export function withTypicalPrices(packages: readonly Package[], typical: TypicalPrices = TYPICAL): Package[] {
  const own = new Set(packages.filter((p) => p.priceCents !== null).map((p) => `${p.store} ${p.ingredientId}`))
  return packages.map((p) => {
    if (p.priceCents !== null || own.has(`${p.store} ${p.ingredientId}`)) return p
    const cents = typicalPrice(p.ingredientId, p.store, p.size, typical)
    return cents === null ? p : { ...p, priceCents: cents }
  })
}

/** Another package size is priced in proportion. */
function typicalPrice(ingredientId: string, store: Store, size: number, typical: TypicalPrices): number | null {
  const known = Object.hasOwn(typical, ingredientId) ? typical[ingredientId]! : null
  return known && Math.max(1, Math.round(((store === 'rimi' ? known[1] : known[2]) * size) / known[0]))
}

/** A price that came from here and not from the user. */
export const isTypical = (p: { priceCents: number | null; priceDate: string | null }): boolean =>
  p.priceCents !== null && p.priceDate === null

/**
 * Everyday prices seen in public listings of Estonian shops in December 2026: the
 * weekly basket of toiduhind.ee, rimi.ee, and Coop and Selver on Wolt. Another size
 * was converted, and a store without a listing has the other store's price. Goods
 * without a trustworthy listing (seafilee, raim) are left out: never add a guess.
 */
const TYPICAL: TypicalPrices = {
  kanafilee: [500, 300, 549],
  hakkliha: [500, 385, 450],
  munad: [10, 289, 299],
  tuunikala: [120, 125, 125],
  riis: [1000, 219, 186],
  pasta: [500, 139, 135],
  tatar: [1000, 180, 180],
  kartul: [2000, 78, 128],
  laatsed: [500, 194, 194],
  oad: [240, 152, 152],
  kikerherned: [240, 97, 97],
  tortilla: [6, 309, 309],
  tomatid: [400, 159, 159],
  sibul: [500, 23, 23],
  porgand: [500, 20, 99],
  kapsas: [1000, 43, 43],
  juust: [500, 488, 448],
  hapukoor: [500, 149, 135],
  piim: [1000, 99, 106],
  kaerahelbed: [500, 119, 135],
  rukkileib: [500, 125, 125],
  // Listed only with a flavour.
  kohupiim: [200, 119, 119],
  jogurt: [1000, 209, 209],
  banaan: [1, 23, 30],
  oun: [1, 46, 55],
  pahklivoi: [350, 499, 499],
  viinerid: [500, 366, 366],
  sink: [150, 195, 195],
  seened: [250, 100, 202],
  paprika: [1, 48, 90],
  kurk: [1, 133, 200],
  mais: [285, 182, 182],
  nuudlid: [250, 159, 159],
  kuskuss: [500, 239, 239],
  manna: [500, 99, 99],
  kodujuust: [200, 139, 139],
  keefir: [1000, 139, 149],
  // National average.
  voi: [200, 255, 255],
  moos: [400, 429, 429],
  kakao: [200, 570, 570],
  oli: [1000, 319, 319],
}
