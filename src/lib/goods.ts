/** Reads goods from free text: pantry notes and shop receipts. */
import type { AppDb } from './db/db'
import type { Ingredient, Package, Store, Unit } from './db/schema'
import { getSettings } from './db/settings'
import { localDate } from './dates'
import { reservedAmounts } from './food'
import { newId } from './id'
import { parseDecimal } from './numbers'
import { addManualItem, InputError, parsePrice, setPantryAmount } from './recipes'

const UNITS: Record<string, [Unit, number]> = {
  g: ['g', 1], kg: ['g', 1000], ml: ['ml', 1], l: ['ml', 1000], tk: ['tk', 1],
}
const NUMBER = String.raw`\d+(?:[.,]\d+)?`
const UNIT = 'kg|g|ml|l|tk'

export interface Quantity {
  amount: number
  unit: Unit
}

/** Whole g, ml or pcs; null when the result is not a usable whole number. */
function toQuantity(text: string, unit: string): Quantity | null {
  const [base, factor] = UNITS[unit.toLowerCase()]!
  const exact = (parseDecimal(text) ?? 0) * factor
  const amount = Math.round(exact)
  return amount > 0 && amount <= 999999 && Math.abs(exact - amount) < 1e-6 ? { amount, unit: base } : null
}

// ---- Matching names ----

/** Lower case words without notes, percentages and the plural d. */
const words = (name: string): string[] =>
  name.toLocaleLowerCase('et').replace(/\(.*?\)/g, ' ').replace(/\d+(?:[.,]\d+)?\s*%/g, ' ')
    .split(/[^\p{L}\d]+/u).filter(Boolean).map((w) => (w.length > 3 ? w.replace(/d$/, '') : w))

const sameName = (a: string, b: string) => words(a).join(' ') === words(b).join(' ')

export const findByName = (name: string, ingredients: readonly Ingredient[]): Ingredient | undefined =>
  ingredients.find((i) => i.name.trim().toLocaleLowerCase('et') === name.trim().toLocaleLowerCase('et')) ??
  ingredients.find((i) => words(i.name).length > 0 && sameName(i.name, name))

/** The ingredient whose every word is in the product name. A longer name is a better match. */
function findInProduct(product: string, ingredients: readonly Ingredient[]): Ingredient | undefined {
  const present = new Set(words(product))
  return ingredients
    .filter((i) => !i.always && words(i.name).length > 0 && words(i.name).every((w) => present.has(w)))
    .sort((a, b) => words(b.name).length - words(a.name).length)[0]
}

// ---- Pantry ----

export interface PantryLine {
  name: string
  /** Null when no amount was written. */
  amount: string | null
  unit: string | null
}

/** "Riis 500 g", "500 g riis", "Pitsa 2" or just "Leib". */
export function parsePantryLine(line: string): PantryLine | null {
  const text = line.trim().replace(/^[-–•*]\s*/, '')
  if (!/\p{L}/u.test(text)) return null
  const after = new RegExp(String.raw`^(.*\p{L}.*?)[\s,:–-]+(${NUMBER})\s*(${UNIT})?\.?$`, 'iu').exec(text)
  if (after) return { name: after[1]!.trim(), amount: after[2]!, unit: after[3] ?? null }
  const before = new RegExp(String.raw`^(${NUMBER})\s*(${UNIT})?\s+(.*\p{L}.*)$`, 'iu').exec(text)
  if (before) return { name: before[3]!.trim(), amount: before[1]!, unit: before[2] ?? null }
  return { name: text, amount: null, unit: null }
}

async function savePantryLine(db: AppDb, line: string, today: string): Promise<string> {
  const parsed = parsePantryLine(line)
  if (!parsed) throw new InputError('Kirjuta ka nimi.')
  const known = findByName(parsed.name, await db.ingredients.toArray())
  if (known?.always) throw new InputError('See on Päeviku jaoks alati olemas.')
  if (known && known.unit !== 'tk' && parsed.amount === null)
    throw new InputError(`Lisa kogus, näiteks ${known.name} 500 ${known.unit}.`)
  const quantity = toQuantity(parsed.amount ?? '1', parsed.unit ?? known?.unit ?? 'tk')
  if (!quantity) throw new InputError('Kogus peab olema nullist suurem täisarv.')
  if (known && known.unit !== quantity.unit) throw new InputError(`Kirjuta kogus ühikus ${known.unit}.`)
  const ingredient: Ingredient = known ??
    { id: newId(), name: parsed.name, unit: quantity.unit, always: false, fresh: false }
  if (!known) await db.ingredients.add(ingredient)
  await setPantryAmount(db, ingredient.id, quantity.amount, today)
  return `${ingredient.name} ${quantity.amount} ${ingredient.unit}`
}

/** Saves every line it understands and returns the others with a reason. */
export function addPantryText(db: AppDb, text: string, today = localDate()) {
  return db.transaction('rw', db.ingredients, db.pantry, async () => {
    const saved: string[] = []
    const failed: { line: string; reason: string }[] = []
    for (const line of text.split('\n').map((l) => l.trim()).filter(Boolean)) {
      try {
        saved.push(await savePantryLine(db, line, today))
      } catch (err) {
        if (!(err instanceof InputError)) throw err
        failed.push({ line, reason: err.message })
      }
    }
    return { saved, failed }
  })
}

/** Removes the stock. Goods that only ever were a pantry note are forgotten too. */
export function removeFromPantry(db: AppDb, ingredientId: string): Promise<void> {
  return db.transaction('rw', db.pantry, db.ingredients, db.packages, db.recipes, db.shopping, async () => {
    await db.pantry.delete(ingredientId)
    await forgetUnused(db, ingredientId)
  })
}

async function forgetUnused(db: AppDb, ingredientId: string): Promise<void> {
  const uses = [
    await db.pantry.where('ingredientId').equals(ingredientId).count(),
    await db.packages.where('ingredientId').equals(ingredientId).count(),
    await db.recipes.filter((r) => r.ingredients.some((a) => a.ingredientId === ingredientId)).count(),
    await db.shopping.filter((i) => i.ingredientId === ingredientId).count(),
  ]
  if (uses.every((n) => n === 0)) await db.ingredients.delete(ingredientId)
}

// ---- Own shopping items ----

/** Adds a line to the list. Food is tied to an ingredient, so that buying it stocks the pantry. */
export function addOwnItem(db: AppDb, text: string, price: string, toPantry: boolean): Promise<void> {
  return db.transaction('rw', db.shopping, db.ingredients, db.packages, async () => {
    const parsed = toPantry ? parsePantryLine(text) : null
    if (!parsed) return addManualItem(db, text, price)
    const known = findByName(parsed.name, await db.ingredients.toArray())
    // Spices are always at home, so there is nothing to stock.
    if (known?.always) return addManualItem(db, text, price)

    let quantity = toQuantity(parsed.amount ?? '1', parsed.unit ?? 'tk')
    if (known && known.unit !== 'tk' && quantity?.unit === 'tk') {
      // "Riis" or "Riis 2" means packages.
      const pack = (await db.packages.where('ingredientId').equals(known.id).sortBy('size'))[0]
      if (!pack) throw new InputError(`Lisa kogus, näiteks ${known.name} 500 ${known.unit}.`)
      quantity = { amount: pack.size * quantity.amount, unit: known.unit }
    }
    if (!quantity) throw new InputError('Kogus peab olema nullist suurem täisarv.')
    if (known && known.unit !== quantity.unit) throw new InputError(`Kirjuta kogus ühikus ${known.unit}.`)
    const ingredient: Ingredient = known ??
      { id: newId(), name: parsed.name, unit: quantity.unit, always: false, fresh: false }
    if (!known) await db.ingredients.add(ingredient)
    await addManualItem(db, ingredient.name, price, { ingredientId: ingredient.id, size: quantity.amount })
  })
}

/** Adds what the recipe still needs, in whole packages. Returns the names of the goods added. */
export function addRecipeToList(db: AppDb, recipeId: string): Promise<string[]> {
  const tables = [db.shopping, db.recipes, db.ingredients, db.packages, db.pantry, db.settings, db.plans]
  return db.transaction('rw', tables, async () => {
    const { store } = await getSettings(db)
    const recipe = await db.recipes.get(recipeId)
    const items = await db.shopping.toArray()
    let order = items.reduce((max, i) => Math.max(max, i.order + 1), 0)
    const reserved = await reservedAmounts(db)
    const added: string[] = []
    for (const { ingredientId, amount } of recipe?.ingredients ?? []) {
      const ingredient = await db.ingredients.get(ingredientId)
      if (!ingredient || ingredient.always) continue
      const listed = items.filter((i) => i.ingredientId === ingredientId)
        .reduce((sum, i) => sum + (i.size ?? 0) * i.count, 0)
      // Food meant for planned dinners is not free for other meals.
      const free = ((await db.pantry.get(ingredientId))?.amount ?? 0) + listed - (reserved.get(ingredientId) ?? 0)
      const short = amount - Math.max(0, free)
      if (short <= 0) continue
      const packs = await db.packages.where('ingredientId').equals(ingredientId)
        .filter((p) => p.store === store).sortBy('size')
      const pack = packs.find((p) => p.priceCents !== null) ?? packs[0]
      const size = pack?.size ?? short
      await db.shopping.add({
        id: newId(), name: ingredient.name, ingredientId, size, count: Math.ceil(short / size),
        priceCents: pack?.priceCents ?? null, priceDate: pack?.priceDate ?? null,
        checked: false, source: 'manual', order: order++,
      })
      added.push(ingredient.name)
    }
    return added
  })
}

export function removeItem(db: AppDb, id: string): Promise<void> {
  return db.transaction('rw', db.shopping, db.pantry, db.ingredients, db.packages, db.recipes, async () => {
    const item = await db.shopping.get(id)
    await db.shopping.delete(id)
    if (item?.ingredientId) await forgetUnused(db, item.ingredientId)
  })
}

// ---- Receipts ----

export interface ReceiptLine {
  product: string
  /** Contents of one package, when written. */
  size: Quantity | null
  /** Price of one package. */
  cents: number
}

const NOT_GOODS =
  /^(kokku|vahesumma|summa|tasuda|maksta|makstud|kaart|pangakaart|sularaha|tagasi|käibemaks|km\b|kmta|soodus|allahindlus|hinnavõit|säästsid|boonus|pant\b|taara|ümardus|kviitung|arve\b|tšekk)/i

function sizeIn(product: string): Quantity | null {
  const found = [...product.matchAll(new RegExp(String.raw`(${NUMBER})\s?(${UNIT})(?![\p{L}\d])`, 'giu'))].at(-1)
  return found ? toQuantity(found[1]!, found[2]!) : null
}

const positiveCents = (text: string): number | null => parsePrice(text.replace(/€|eur/i, '')) ?? null

/**
 * Reads "name; size; price" lines and, as far as the text kept name and price
 * on one line, a plain receipt. The user confirms every price afterwards.
 */
export function parseReceipt(text: string): { store: Store | null; lines: ReceiptLine[] } {
  const store = /rimi/i.test(text) ? 'rimi' : /coop|konsum|maksimarket/i.test(text) ? 'coop' : null
  const lines: ReceiptLine[] = []
  /** The last product name, for a "2 x 1,29" line below it. */
  let product: string | null = null
  let priced: ReceiptLine | null = null

  for (const raw of text.split('\n')) {
    const line = raw.trim().replace(/^[-•*|]\s*/, '')
    if (!line) continue

    const fields = line.split(/[;|]/).map((f) => f.trim())
    if (fields.length >= 3) {
      const cents = positiveCents(fields[2]!)
      if (fields[0] && cents) lines.push({ product: fields[0], size: sizeIn(fields[1]!), cents })
      continue
    }
    if (NOT_GOODS.test(line)) {
      product = priced = null
      continue
    }

    const count = new RegExp(String.raw`^(${NUMBER})\s*(${UNIT})?\s*[x×*]\s*(\d+[.,]\d{2})(?!\d)`, 'i').exec(line)
    if (count) {
      const cents = positiveCents(count[3]!)
      if (product && cents) {
        // Loose goods are priced per kilogram.
        const size = count[2]?.toLowerCase() === 'kg' ? { amount: 1000, unit: 'g' as const } : sizeIn(product)
        if (priced) Object.assign(priced, { size, cents })
        else lines.push({ product, size, cents })
      }
      product = priced = null
      continue
    }

    const item = /^(.*\p{L}.*?)\s+(-?)(\d{1,4}[.,]\d{2})\s*(?:€|eur)?\s*[A-Z]?$/iu.exec(line)
    const cents = item && !item[2] ? positiveCents(item[3]!) : null
    if (item && cents) {
      product = item[1]!
      lines.push((priced = { product, size: sizeIn(product), cents }))
    } else {
      priced = null
      product = item || !/\p{L}/u.test(line) ? null : line
    }
  }
  return { store, lines }
}

export interface PriceSuggestion extends ReceiptLine {
  ingredientId: string | null
  /** Whole amount in the ingredient's unit, or null when the user has to enter it. */
  packageSize: number | null
  /** Certain enough to be ticked in advance. */
  sure: boolean
}

export function suggestPrices(
  lines: readonly ReceiptLine[], ingredients: readonly Ingredient[], packages: readonly Package[], store: Store,
): PriceSuggestion[] {
  return lines.map((line) => {
    const goods = ingredients.filter((i) => !i.always)
    const ingredient = findByName(line.product, goods) ?? findInProduct(line.product, goods)
    if (!ingredient) return { ...line, ingredientId: null, packageSize: null, sure: false }
    // The label shows the gross weight, the ingredient counts the drained one.
    const drained = /nõrutatud/i.test(ingredient.name)
    const read = !drained && line.size?.unit === ingredient.unit ? line.size.amount : null
    const known = packages.filter((p) => p.store === store && p.ingredientId === ingredient.id)
    return {
      ...line,
      ingredientId: ingredient.id,
      packageSize: read ?? (known.length === 1 ? known[0]!.size : null),
      sure: read !== null,
    }
  })
}

export interface ConfirmedPrice {
  ingredientId: string
  size: number
  cents: number
}

export function saveReceiptPrices(
  db: AppDb, store: Store, prices: readonly ConfirmedPrice[], today = localDate(),
): Promise<void> {
  return db.transaction('rw', db.packages, async () => {
    for (const { ingredientId, size, cents } of prices) {
      const known = await db.packages.where('ingredientId').equals(ingredientId)
        .filter((p) => p.store === store).toArray()
      // A lone package without a price only holds a guessed size, so the real one replaces it.
      const target = known.find((p) => p.size === size) ??
        (known.length === 1 && known[0]!.priceCents === null ? known[0] : undefined)
      await db.packages.put({
        id: target?.id ?? newId(), ingredientId, store, size, priceCents: cents, priceDate: today,
      })
    }
  })
}

/** Sent with the photo to the AI app the user prefers. */
export const receiptRequest = (ingredients: readonly Ingredient[]): string =>
  [
    'Loe pildil olevalt poetšekilt toidukaupade hinnad.',
    'Vasta ainult ridadega, ilma muu tekstita. Esimene rida: Pood: Rimi või Pood: Coop.',
    'Seejärel iga kaup eraldi real kujul: nimi; pakendi suurus; ühe pakendi hind\nNäide kujust: Nimi; 500 g; 0,00',
    [
      'Reeglid:',
      '- Kui kaup vastab mõnele allolevale nimele, kasuta täpselt seda nime. Muidu kirjuta nimi nagu tšekil.',
      '- Hind on ühe pakendi hind ilma soodustuseta, mitte mitme paki summa.',
      '- Kaalukauba suurus on 1000 g ja hind on kilohind.',
      '- Kui suurust tšekil pole, jäta see tühjaks. Nõrutatud kaupadel jäta suurus alati tühjaks.',
      '- Kui hinda pole selgelt näha, jäta rida välja. Ära paku midagi ise.',
    ].join('\n'),
    `Nimed: ${ingredients.filter((i) => !i.always).map((i) => i.name).join(', ')}`,
  ].join('\n\n')
