import type { AppDb } from './db/db'
import type { Amount, Goal, Ingredient, PantryItem, Recipe, Settings, ShoppingItem, WeekPlan } from './db/schema'
import { getSettings } from './db/settings'
import { formatWeekday } from './dates'
import { weightTrend } from './profile'
import { loadPlan, needsFreshnessCheck } from './food'
import { formatCents, formatDecimal } from './numbers'
import { withTypicalPrices } from './typicalPrices'

export interface AdvisorData {
  settings: Settings
  weightKg: number | null
  plan: WeekPlan | null
  recipes: Recipe[]
  ingredients: Ingredient[]
  pantry: PantryItem[]
  shopping: ShoppingItem[]
  prices: (Amount & { cents: number; date: string })[]
}

const GOALS: Record<Goal, string> = { gain: 'kaalus juurde võtta', keep: 'kaalu hoida', lose: 'kaalust alla võtta' }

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

  const profile = [
    s.birthYear !== null && `Sünniaasta: ${s.birthYear}`,
    s.heightCm !== null && `Pikkus: ${s.heightCm} cm`,
    data.weightKg !== null && `Kaal: ${formatDecimal(data.weightKg, 1)} kg`,
    s.goal && `Eesmärk: ${GOALS[s.goal]}`,
    s.avoid && `Allergiad ja mida ma ei söö: ${s.avoid}`,
    s.avoidIngredients.length > 0 &&
      `Väldin: ${s.avoidIngredients.map((id) => ingredients.get(id)?.name ?? id).join(', ')}`,
  ].filter((line) => typeof line === 'string' && line !== '')

  return [
    'Aita mul nädala toidud ja ostud läbi mõelda. Vasta eesti keeles, lühidalt ja konkreetselt.',
    // The name stays out: the answer does not need it.
    ...(profile.length ? [`Minust:\n${profile.join('\n')}`] : []),
    [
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
      'Hinnad (kuupäevaga on minu sisestatud)',
      data.prices.map((p) => `${amount(p.ingredientId, p.amount)}: ${formatCents(p.cents)} (${p.date})`),
      'puuduvad',
    ),
    [
      'Palun ütle:',
      '1. Mida tasub sel nädalal osta ja mida mitte?',
      '2. Mis kapist tuleks kõigepealt ära süüa?',
      '3. Üks või kaks muudatust, mis teeksid menüü odavamaks või valgurikkamaks.',
      '4. Mida võiks süüa hommikul ja koolis?',
      'Kasuta ainult minu antud hindu. Kui hind puudub, ütle seda, ära paku ise hinda.',
    ].join('\n'),
  ].join('\n\n')
}

export async function loadQuestion(db: AppDb, today: string): Promise<string> {
  const settings = await getSettings(db)
  const priced = withTypicalPrices(await db.packages.toArray())
    .filter((p) => p.store === settings.store && p.priceCents !== null)
  return buildQuestion({
    settings,
    weightKg: weightTrend(await db.weights.toArray(), today).last?.kg ?? null,
    plan: await loadPlan(db, today),
    recipes: await db.recipes.toArray(),
    ingredients: await db.ingredients.toArray(),
    pantry: await db.pantry.toArray(),
    shopping: await db.shopping.toArray(),
    prices: priced.map((p) => ({
      ingredientId: p.ingredientId, amount: p.size, cents: p.priceCents!, date: p.priceDate ?? 'ligikaudne',
    })),
  }, today)
}
