/** A priced package that can be bought any number of times. */
export interface Offer {
  packageId: string
  size: number
  priceCents: number
  /** Null for an approximate price. */
  priceDate: string | null
}

export interface OfferCount extends Offer {
  count: number
}

/**
 * Cheapest whole-package mix for every need from 0 to maxNeed.
 * Ties go to the mix with fewer packages, then to the larger package.
 */
export class CoverTable {
  private readonly cost: Float64Array
  private readonly packs: Float64Array
  private readonly choice: Int32Array
  private readonly offers: Offer[]

  constructor(offers: Offer[], maxNeed: number) {
    this.offers = [...offers].sort((a, b) => b.size - a.size || a.priceCents - b.priceCents)
    this.cost = new Float64Array(maxNeed + 1)
    this.packs = new Float64Array(maxNeed + 1)
    this.choice = new Int32Array(maxNeed + 1).fill(-1)
    for (let need = 1; need <= maxNeed; need++) {
      this.cost[need] = Infinity
      this.offers.forEach((offer, i) => {
        const rest = Math.max(0, need - offer.size)
        const cost = this.cost[rest]! + offer.priceCents
        const packs = this.packs[rest]! + 1
        if (cost < this.cost[need]! || (cost === this.cost[need] && packs < this.packs[need]!)) {
          this.cost[need] = cost
          this.packs[need] = packs
          this.choice[need] = i
        }
      })
    }
  }

  costOf(need: number): number {
    return this.cost[need] ?? Infinity
  }

  mixFor(need: number): OfferCount[] {
    const counts = new Map<Offer, number>()
    for (let left = need; left > 0; ) {
      const offer = this.offers[this.choice[left]!]!
      counts.set(offer, (counts.get(offer) ?? 0) + 1)
      left -= offer.size
    }
    return [...counts].map(([offer, count]) => ({ ...offer, count }))
  }
}
