/** Reading and changing the pantry inside a transaction. */
import type { AppDb } from './db/db'
import type { Amount, PantryItem, ShoppingItem } from './db/schema'

export type Pantry = Map<string, PantryItem>

export const readPantry = async (db: AppDb): Promise<Pantry> =>
  new Map((await db.pantry.toArray()).map((p) => [p.ingredientId, p]))

export function stock(pantry: Pantry, item: ShoppingItem, today: string): void {
  if (!item.ingredientId || !item.size) return
  const amount = (pantry.get(item.ingredientId)?.amount ?? 0) + item.size * item.count
  pantry.set(item.ingredientId, { ingredientId: item.ingredientId, amount, updated: today })
}

/** Takes up to the wanted amount and returns what was actually taken. */
export function take(pantry: Pantry, { ingredientId, amount }: Amount): Amount {
  const item = pantry.get(ingredientId)
  const taken = Math.min(item?.amount ?? 0, amount)
  if (item) item.amount -= taken
  return { ingredientId, amount: taken }
}

export async function savePantry(db: AppDb, pantry: Pantry): Promise<void> {
  const rows = [...pantry.values()]
  await db.pantry.bulkPut(rows.filter((p) => p.amount > 0))
  await db.pantry.bulkDelete(rows.filter((p) => p.amount <= 0).map((p) => p.ingredientId))
}

/** Returns what was taken, exactly as much as there really was. */
export function putBack(pantry: Pantry, used: readonly Amount[], date: string): void {
  for (const { ingredientId, amount } of used) {
    const item = pantry.get(ingredientId)
    if (item) item.amount += amount
    else pantry.set(ingredientId, { ingredientId, amount, updated: date })
  }
}
