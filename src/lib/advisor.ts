import type { AppDb } from './db/db'
import type { Amount, Ingredient, PantryItem, Recipe, Settings, ShoppingItem, WeekPlan } from './db/schema'
import { getSettings } from './db/settings'
import { formatWeekday } from './dates'
import { loadPlan, needsFreshnessCheck } from './food'
import { formatCents } from './numbers'

export interface AdvisorData {
  settings: Settings
  plan: WeekPlan | null
  recipes: Recipe[]
  ingredients: Ingredient[]
  pantry: PantryItem[]
  shopping: ShoppingItem[]
  prices: (Amount & { cents: number; date: string })[]
}

/**
 * The weekly question for whichever AI app the user prefers. The app itself
 * never sends it anywhere.
 */
export function buildQuestion(data: AdvisorData, today: string): string {
  const { settings: s, plan } = data
  const ingredients = new Map(data.ingredients.map((i) => [i.id, i]))
  const recipes = new Map(data.recipes.map((r) => [r.id, r]))
  const amount = (id: string, n: number) => `${ingredients.get(id)?.name ?? id} ${n} ${ingredients.get(id)?.unit ?? ''}`.trim()
  const list = (title: string, rows: string[], empty: string) =>
    [`${title}:`, ...(rows.length ? rows.map((r) => `- ${r}`) : [`- ${empty}`])].join('\n')

  return [
    'Aita mul nädala toidud ja ostud läbi mõelda. Vasta eesti keeles, lühidalt ja konkreetselt.',
    [
      `Päeva eesmärk: ${s.kcalTarget} kcal`,
      `Õhtusöök: vähemalt ${s.minDinnerKcal} kcal, ${s.dinners} korda nädalas, ühele inimesele`,
      `Eelarve: ${s.budgetCents === null ? 'määramata' : formatCents(s.budgetCents)}`,
      `Pood: ${s.store === 'rimi' ? 'Rimi' : 'Coop'}`,
    ].join('\n'),
    list(
      'Menüü',
      (plan?.dinners ?? []).map((d) =>
        `${formatWeekday(d.date)}: ${recipes.get(d.recipeId)?.name ?? 'kustutatud retsept'}${d.used ? ' (tehtud)' : ''}`),
      'pole koostatud',
    ),
    list(
      'Kapis on',
      data.pantry.map((p) => {
        const ingredient = ingredients.get(p.ingredientId)
        const old = ingredient && needsFreshnessCheck(p, ingredient, today)
        return amount(p.ingredientId, p.amount) + (old ? ' (vajab värskuse kontrolli)' : '')
      }),
      'ei midagi',
    ),
    list(
      'Ostunimekirjas on',
      data.shopping.filter((i) => !i.checked).map((i) =>
        `${i.name}${i.size && i.ingredientId ? `, ${i.count} × ${i.size} ${ingredients.get(i.ingredientId)?.unit ?? ''}` : ''}`),
      'ei midagi',
    ),
    list(
      'Minu sisestatud hinnad',
      data.prices.map((p) => `${amount(p.ingredientId, p.amount)}: ${formatCents(p.cents)} (${p.date})`),
      'puuduvad',
    ),
    [
      'Palun ütle:',
      '1. Mida tasub sel nädalal osta ja mida mitte?',
      '2. Mis kapist tuleks kõigepealt ära süüa?',
      '3. Üks või kaks muudatust, mis teeksid menüü odavamaks või valgurikkamaks.',
      '4. Mida võiks süüa hommikul ja koolis, et päeva eesmärk täis saaks?',
      'Kasuta ainult minu antud hindu. Kui hind puudub, ütle seda, ära paku ise hinda.',
    ].join('\n'),
  ].join('\n\n')
}

export async function loadQuestion(db: AppDb, today: string): Promise<string> {
  const settings = await getSettings(db)
  const priced = await db.packages.filter((p) => p.store === settings.store && p.priceCents !== null).toArray()
  return buildQuestion({
    settings,
    plan: await loadPlan(db, today),
    recipes: await db.recipes.toArray(),
    ingredients: await db.ingredients.toArray(),
    pantry: await db.pantry.toArray(),
    shopping: await db.shopping.toArray(),
    prices: priced.map((p) => ({
      ingredientId: p.ingredientId, amount: p.size, cents: p.priceCents!, date: p.priceDate ?? '',
    })),
  }, today)
}
