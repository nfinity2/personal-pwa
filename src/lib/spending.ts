/** What the user has spent in shops, from ticked goods and sums typed by hand. */
import { localDate } from './dates'
import type { AppDb } from './db/db'
import type { Purchase } from './db/schema'
import { mondayOf } from './food'
import { newId } from './id'
import { InputError, parsePrice } from './recipes'

export interface Spending {
  week: number
  month: number
  lastMonth: number
}

export function summarize(purchases: readonly Purchase[], today: string): Spending {
  const month = today.slice(0, 7)
  const [y, m] = month.split('-').map(Number) as [number, number]
  const before = m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, '0')}`
  const sum = (fits: (date: string) => boolean) =>
    purchases.reduce((total, p) => total + (p.date <= today && fits(p.date) ? p.cents : 0), 0)
  return {
    week: sum((d) => d >= mondayOf(today)),
    month: sum((d) => d.startsWith(month)),
    lastMonth: sum((d) => d.startsWith(before)),
  }
}

export async function addPurchase(db: AppDb, date: string, sum: string, today = localDate()): Promise<void> {
  const cents = parsePrice(sum)
  if (!cents) throw new InputError('Sisesta summa, näiteks 12,50.')
  if (!/^\d{4}-\d\d-\d\d$/.test(date) || date > today) throw new InputError('Vali tänane või varasem kuupäev.')
  await db.purchases.add({ id: newId(), date, cents, unpriced: 0 })
}

export const deletePurchase = (db: AppDb, id: string): Promise<void> => db.purchases.delete(id)
