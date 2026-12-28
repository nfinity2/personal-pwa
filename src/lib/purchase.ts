import type { Purchase, ShoppingItem } from './db/schema'
import { newId } from './id'

/** Null when no price is known: a sum is never guessed. */
export function toPurchase(bought: readonly ShoppingItem[], date: string): Purchase | null {
  const cents = bought.reduce((sum, i) => sum + (i.priceCents ?? 0) * i.count, 0)
  return cents ? { id: newId(), date, cents, unpriced: bought.filter((i) => i.priceCents === null).length } : null
}
