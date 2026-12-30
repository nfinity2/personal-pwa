/** Reads a recipe that the user's AI app turned from a link, text or picture into plain lines. */
import type { AppDb } from './db/db'
import type { Ingredient, Meal, Unit } from './db/schema'
import { getSettings } from './db/settings'
import { findByName, findInProduct, isAlwaysHome, parsePantryLine } from './goods'
import { parseDecimal } from './numbers'
import { addPackage, createIngredient, InputError, parseWhole, saveRecipe, STORES } from './recipes'
import { withTypicalPrices } from './typicalPrices'

// ---- Instruction for the AI app ----

const FIRST_LINE = 'Kirjuta mulle retsept ümber kindlal kujul.'

/** `source` is a link, the text of a recipe, or empty when a picture says it all. */
export function recipeRequest(ingredients: readonly Ingredient[], source: string): string {
  const always = ingredients.find((i) => i.always)
  const names = (unit: Unit) =>
    `Kogus ühikus ${unit}: ${ingredients.filter((i) => !i.always && i.unit === unit).map((i) => i.name).join(', ')}`
  return [
    FIRST_LINE,
    source.trim() ? `Retsept: ${source.trim()}` : 'Retsept on lisatud pildil.',
    'Vasta ainult nende ridadega, ilma muu tekstita:',
    [
      'Nimi: roa nimi', 'Toidukord: hommik, õhtu või vahepala', 'Aeg: minutid', 'Kalorid: kcal', 'Valk: grammid',
      'Ained:', 'nimi; kogus; ühik (g, ml või tk)', 'Sammud:', 'iga samm eraldi real',
    ].join('\n'),
    [
      'Reeglid:',
      '- Kogused, kalorid ja valk on ühele inimesele üheks söögikorraks. Kui retsept on mitmele, jaga kogused.',
      '- Kogused on täisarvud. Lusikad ja klaasid arvuta ümber grammideks või milliliitriteks.',
      '- Kui aine vastab mõnele allolevale nimele, kasuta täpselt seda nime ja ühikut. Muidu kirjuta lihtne eestikeelne nimi.',
      ...(always ? [`- Sool, pipar ja kuivad maitseained pane kokku ühele reale: ${always.name}; 1; ${always.unit}. Sammudes nimeta need eraldi.`] : []),
      '- Vett ära ainete hulka kirjuta.',
      '- Kui kaloreid või valku pole kirjas, arvuta need ainete põhjal.',
      '- Köögis on pliit, pann, potid ja mikrolaineahi. Ahju, sügavkülma ega blenderit pole. Kohanda sammud selle järgi. Kui see pole võimalik, ütle seda esimeses sammus.',
      '- Kirjuta sammud eesti keeles, lühidalt ja oma sõnadega.',
      '- Kui sa ei saa linki avada või retsepti näha, ära paku ega mõtle midagi välja. Vasta siis ainult ühe reaga: Ei saanud lugeda: põhjus',
    ].join('\n'),
    `Nimed:\n${(['g', 'ml', 'tk'] as const).map(names).join('\n')}`,
  ].join('\n\n')
}

// ---- Reading the answer ----

export interface ImportedIngredient {
  name: string
  /** Null when no usable amount was written. */
  amount: number | null
  unit: Unit | null
}

export interface ImportedRecipe {
  name: string
  meal: Meal
  /** Null when missing, so that the user fills it in. */
  minutes: number | null
  kcal: number | null
  protein: number | null
  ingredients: ImportedIngredient[]
  steps: string[]
}

const UNITS: Record<string, [Unit, number]> = {
  g: ['g', 1], gr: ['g', 1], kg: ['g', 1000],
  ml: ['ml', 1], cl: ['ml', 10], dl: ['ml', 100], l: ['ml', 1000], tl: ['ml', 5], sl: ['ml', 15],
  tk: ['tk', 1], tükk: ['tk', 1], tükki: ['tk', 1],
}

/** "1,5" and "kg", or "1,5 kg" in one piece. Rounded, because the app counts whole units. */
function readAmount(text: string, unit: string): Pick<ImportedIngredient, 'amount' | 'unit'> {
  const half = text.replace(/(\d)?\s*½/g, (_, whole: string | undefined) => `${whole ?? 0},5`)
  const m = /^(?:ca|umbes|~|≈)?\s*(\d+(?:[.,]\d+)?)(?:\s*\/\s*(\d+))?\s*(\p{L}*)\.?$/iu.exec(half.trim())
  const known = UNITS[(unit.trim() || m?.[3] || '').replace(/\.$/, '').toLowerCase()]
  const number = m ? parseDecimal(m[1]!)! / Number(m[2] ?? 1) : 0
  // A unit such as "peotäis" cannot be turned into a number.
  const unclear = !known && (unit.trim() || m?.[3])
  if (!Number.isFinite(number) || number <= 0 || unclear) return { amount: null, unit: known?.[0] ?? null }
  const amount = Math.max(1, Math.round(number * (known?.[1] ?? 1)))
  return { amount: amount <= 999999 ? amount : null, unit: known?.[0] ?? null }
}

function readIngredient(line: string): ImportedIngredient | null {
  const fields = line.replace(/^\|\s*|\s*\|$/g, '').split(/[;|\t]/).map((f) => f.trim())
  if (fields.length === 1) {
    const loose = parsePantryLine(line)
    return loose && { name: loose.name, ...readAmount(loose.amount ?? '', loose.unit ?? '') }
  }
  const [name = '', amount = '', unit = ''] = fields
  if (!/\p{L}/u.test(name) || /^kogus/i.test(amount)) return null
  return { name, ...readAmount(amount, unit) }
}

/** Boiled or drunk, water comes from the tap. */
const WATER = /^(?:(?:külm|kuum|soe|keev)\s+)?(?:joogi|kraani)?vesi$|^vett$/i

/** "650 kcal", "1 050" or "40,5 g" as a whole number. */
function readWhole(text: string): number | null {
  const m = /\d+(?:[.,]\d+)?/.exec(text.replace(/(\d)[\s.,](\d{3})(?!\d)/g, '$1$2'))
  const n = m ? Math.round(parseDecimal(m[0])!) : null
  return n !== null && n <= 999999 ? n : null
}

function readMinutes(text: string): number | null {
  const hours = /(\d+(?:[.,]\d+)?)\s*(?:h|t|tund|tundi)(?!\p{L})/iu.exec(text)
  if (!hours) return readWhole(text)
  return Math.round(parseDecimal(hours[1]!)! * 60) + (readWhole(text.slice(hours.index + hours[0].length)) ?? 0)
}

const readMeal = (text: string): Meal =>
  /hommik/i.test(text) ? 'breakfast' : /vahepala|suupiste/i.test(text) ? 'snack' : 'dinner'

const FIELD = /^(nimi|toidukord|aeg|kalorid|valk)\s*(?:\([^)]*\))?\s*:\s*(.*)$/i
const INGREDIENTS = /^(?:ained|koostisained|koostis)\s*(?:\([^)]*\))?\s*:?$/i
const STEPS = /^(?:sammud|valmistamine|juhised)(?:\s*:\s*(.*)|)$/i

/** Markup and list marks an AI app may add around the asked lines. */
const clean = (line: string): string =>
  line.replace(/\*\*|__|`/g, '').trim()
    .replace(/^#+\s*/, '').replace(/^[-–•*]\s+/, '').replace(/^\d{1,2}[.)]\s+/, '').trim()

/** Throws an InputError with a message for the user when there is no recipe in the text. */
export function parseRecipe(text: string): ImportedRecipe {
  if (text.includes(FIRST_LINE)) throw new InputError('See on juhis, mitte vastus. Kopeeri AI vastus ja proovi uuesti.')
  const recipe: ImportedRecipe = {
    name: '', meal: 'dinner', minutes: null, kcal: null, protein: null, ingredients: [], steps: [],
  }
  let part: 'fields' | 'ingredients' | 'steps' = 'fields'

  for (const raw of text.split(/\r?\n/)) {
    if (/^\s*```/.test(raw)) continue
    const line = clean(raw)
    if (!line || /^[-|:\s=]+$/.test(line)) continue

    const refused = /^ei saanud lugeda\s*[:.]?\s*(.*)$/i.exec(line)
    if (refused)
      throw new InputError(`AI ei saanud retsepti lugeda${refused[1] ? `: ${refused[1].replace(/\.$/, '')}` : ''}. Proovi ekraanipildi või retsepti tekstiga.`)

    if (INGREDIENTS.test(line)) {
      part = 'ingredients'
      continue
    }
    if (part === 'steps') {
      recipe.steps.push(line)
      continue
    }
    const steps = STEPS.exec(line)
    if (steps) {
      part = 'steps'
      if (steps[1]) recipe.steps.push(clean(steps[1]))
      continue
    }
    const field = FIELD.exec(line)
    if (field) {
      const value = field[2]!.trim()
      switch (field[1]!.toLowerCase()) {
        case 'nimi': recipe.name = value; break
        case 'toidukord': recipe.meal = readMeal(value); break
        case 'aeg': recipe.minutes = readMinutes(value); break
        case 'kalorid': recipe.kcal = readWhole(value); break
        case 'valk': recipe.protein = readWhole(value); break
      }
      continue
    }
    if (part === 'ingredients' || line.includes(';')) {
      const item = readIngredient(line)
      if (item && !WATER.test(item.name)) recipe.ingredients.push(item)
    }
  }
  if (!recipe.ingredients.length)
    throw new InputError('Retsepti ei leidnud. Kopeeri kogu AI vastus, kus on read „Nimi:“, „Ained:“ ja „Sammud:“.')
  return recipe
}

// ---- Matching ingredients ----

const SPICE = new RegExp(
  String.raw`(?<!\p{L})(?:maitseaine\p{L}*|kaneel|kurkum|karri|(?:karri|paprika|suitsupaprika|tšilli|küüslaugu|sibula|ingveri)pulber|` +
  String.raw`suitsupaprika|tšillihelbed|oregano|tüümian|rosmariin|loorber(?:i?leht|ilehed)?|(?:vürts)?köömned|(?:vürts)?köömen|` +
  String.raw`kardemon|muskaatpähkel|nelk|garam masala|kuivatatud (?:basiilik|koriander|petersell|till|ürdid))(?!\p{L})`, 'iu')

export interface ImportRow {
  /** Name as in the recipe; a new ingredient gets it. */
  name: string
  /** Null for an ingredient the app does not know yet. */
  ingredientId: string | null
  /** Used for a new ingredient; a known one has its own. */
  unit: Unit
  /** As typed; empty when the user has to enter it. */
  amount: string
  /** What the recipe said, when its unit does not suit the known ingredient. */
  said: string | null
}

const capital = (name: string) => name.charAt(0).toLocaleUpperCase('et') + name.slice(1)

export function matchIngredients(items: readonly ImportedIngredient[], ingredients: readonly Ingredient[]): ImportRow[] {
  const always = ingredients.find((i) => i.always)
  const rows: ImportRow[] = []
  for (const item of items) {
    // "Pasta või riis": the first one will do. "Soolata või" stays whole.
    const name = item.name.replace(/\s+või\s+\p{L}.*$/u, '')
    let match = findByName(name, ingredients)
    if (!match && always && (isAlwaysHome(name, ingredients) || SPICE.test(name))) match = always
    if (!match) {
      const near = findInProduct(name, ingredients)
      // Only a certain name may differ in unit, because then the amount has to be typed again.
      if (near && near.unit === (item.unit ?? near.unit)) match = near
    }
    const unit = match?.unit ?? item.unit ?? 'tk'
    const suits = item.unit === null || item.unit === unit
    const row: ImportRow = {
      name: capital(name), ingredientId: match?.id ?? null, unit,
      amount: match?.always ? '1' : item.amount !== null && suits ? String(item.amount) : '',
      said: !match?.always && item.amount !== null && !suits ? `${item.amount} ${item.unit}` : null,
    }
    const same = rows.find((r) =>
      match ? r.ingredientId === match.id : r.ingredientId === null && r.name === row.name && r.unit === row.unit)
    if (!same) rows.push(row)
    else if (!match?.always) {
      // An unreadable part makes the sum unknown.
      same.amount = same.amount && row.amount ? String(Number(same.amount) + Number(row.amount)) : ''
      same.said ??= row.said
    }
  }
  return rows
}

// ---- Saving ----

/** Guessed like the seeded sizes; the first receipt or the user corrects them. */
const PACKAGE_SIZE: Record<Unit, string> = { g: '500', ml: '500', tk: '1' }

export interface ImportDraft {
  name: string
  meal: Meal
  kcal: string
  protein: string
  minutes: string
  steps: string
  rows: ImportRow[]
}

/**
 * Saves the recipe with the ingredients it adds. `unpriced` names what still
 * needs a price in the user's store before the menu can use the recipe.
 */
export function saveImported(db: AppDb, draft: ImportDraft): Promise<{ id: string; unpriced: string[] }> {
  return db.transaction('rw', db.recipes, db.ingredients, db.packages, db.settings, async () => {
    const amounts = new Map<string, number>()
    for (const row of draft.rows) {
      const amount = parseWhole(row.amount)
      if (!amount) throw new InputError(`${row.name}: kirjuta kogus täisarvuna.`)
      let id = row.ingredientId
      if (id === null) {
        const known = findByName(row.name, await db.ingredients.toArray())
        if (known && (known.always || known.unit !== row.unit))
          throw new InputError(`${row.name}: see aine on juba olemas, vali see nimekirjast.`)
        id = known?.id ?? (await createIngredient(db, {
          name: row.name, unit: row.unit, fresh: false,
          sizes: { rimi: PACKAGE_SIZE[row.unit], coop: PACKAGE_SIZE[row.unit] },
        }))
      }
      amounts.set(id, (amounts.get(id) ?? 0) + amount)
    }

    const { rows: _, ...fields } = draft
    const id = await saveRecipe(db, {
      ...fields, id: null,
      ingredients: [...amounts].map(([ingredientId, amount]) => ({ ingredientId, amount: String(amount) })),
    })
    // The numbers come from an AI app, not from the user.
    await db.recipes.update(id, { estimated: true })

    const { store } = await getSettings(db)
    const unpriced: string[] = []
    for (const ingredientId of amounts.keys()) {
      const ingredient = (await db.ingredients.get(ingredientId))!
      if (ingredient.always) continue
      const packs = await db.packages.where('ingredientId').equals(ingredientId).toArray()
      // Goods known only from a pantry note have no package, so there would be nowhere to enter a price.
      for (const s of STORES)
        if (!packs.some((p) => p.store === s.value)) await addPackage(db, ingredientId, s.value, PACKAGE_SIZE[ingredient.unit])
      if (!withTypicalPrices(packs).some((p) => p.store === store && p.priceCents !== null)) unpriced.push(ingredient.name)
    }
    return { id, unpriced }
  })
}
