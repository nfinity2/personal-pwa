import { localDate } from '../dates'
import type { Exercise, Ingredient, Package, PantryItem, Recipe, Row, WorkoutDay } from './schema'

/**
 * First-run contents. Prices are always null: only the user enters prices.
 * Package sizes and nutrition are estimates that the user can edit.
 */
export function seedRows(): Record<string, Row[]> {
  return {
    exercises: exercises(),
    ingredients: INGREDIENTS.map(([id, name, unit, , flag]) => ({
      id, name, unit, always: flag === 'always', fresh: flag === 'fresh',
    })) satisfies Ingredient[],
    packages: packages(),
    pantry: [{ ingredientId: 'oli', amount: 500, updated: localDate() }] satisfies PantryItem[],
    recipes: RECIPES.map((r) => ({ ...r, estimated: true, archived: false })) satisfies Recipe[],
  } as unknown as Record<string, Row[]>
}

// ---- Exercises: cables, dumbbells, bench, squat rack, leg press, lat pulldown, row ----

type Kind = 'compound' | 'isolation'

const EXERCISES: Record<WorkoutDay, [name: string, kind: Kind, incrementKg: number][]> = {
  chest: [
    ['Lamades surumine kangiga', 'compound', 2.5],
    ['Kaldpingil surumine hantlitega', 'compound', 2],
    ['Lendamine plokkidel', 'isolation', 2.5],
    ['Triitseps plokil', 'isolation', 2.5],
  ],
  back: [
    ['Ploki allatõmme', 'compound', 2.5],
    ['Sõudmine istudes', 'compound', 2.5],
    ['Sõudmine hantliga', 'compound', 2],
    ['Tõmme näole plokil', 'isolation', 2.5],
    ['Biitseps hantlitega', 'isolation', 1],
  ],
  lower: [
    ['Kükk kangiga', 'compound', 2.5],
    ['Rumeenia jõutõmme', 'compound', 2.5],
    ['Jalapress', 'compound', 5],
    ['Bulgaaria kükk hantlitega', 'compound', 2],
    ['Säärelihased jalapressil', 'isolation', 5],
  ],
  upper: [
    ['Õlgadelt surumine hantlitega', 'compound', 2],
    ['Ploki allatõmme kitsa haardega', 'compound', 2.5],
    ['Kaldpingil surumine kangiga', 'compound', 2.5],
    ['Külgtõsted hantlitega', 'isolation', 1],
    ['Biitseps plokil', 'isolation', 2.5],
    ['Triitseps pea kohal plokil', 'isolation', 2.5],
  ],
}

function exercises(): Exercise[] {
  return Object.entries(EXERCISES).flatMap(([day, list]) =>
    list.map(([name, kind, incrementKg], order) => ({
      id: `${day}-${order}`,
      day: day as WorkoutDay,
      order,
      name,
      sets: 2,
      repMin: kind === 'compound' ? 6 : 10,
      repMax: kind === 'compound' ? 10 : 15,
      restSec: 120,
      incrementKg,
      archived: false,
    })),
  )
}

// ---- Food ----

/** [id, name, unit, usual package size, flag] */
const INGREDIENTS: [string, string, Ingredient['unit'], number, ('always' | 'fresh')?][] = [
  ['kanafilee', 'Kanafilee', 'g', 500, 'fresh'],
  ['hakkliha', 'Hakkliha', 'g', 500, 'fresh'],
  ['munad', 'Munad', 'tk', 10],
  ['tuunikala', 'Tuunikala (nõrutatud)', 'g', 120],
  ['riis', 'Riis', 'g', 1000],
  ['pasta', 'Pasta', 'g', 500],
  ['tatar', 'Tatar', 'g', 1000],
  ['kartul', 'Kartul', 'g', 2000],
  ['laatsed', 'Punased läätsed', 'g', 500],
  ['oad', 'Punased oad (nõrutatud)', 'g', 240],
  ['kikerherned', 'Kikerherned (nõrutatud)', 'g', 240],
  ['tortilla', 'Tortillad', 'tk', 6],
  ['tomatid', 'Purustatud tomatid', 'g', 400],
  ['sibul', 'Sibul', 'g', 500],
  ['porgand', 'Porgand', 'g', 500],
  ['kapsas', 'Kapsas', 'g', 1000],
  ['juust', 'Juust', 'g', 500, 'fresh'],
  ['hapukoor', 'Hapukoor 20%', 'g', 500, 'fresh'],
  ['piim', 'Piim', 'ml', 1000, 'fresh'],
  ['oli', 'Toiduõli', 'ml', 1000],
  ['maitseained', 'Sool, pipar, maitseained', 'g', 1, 'always'],
]

function packages(): Package[] {
  return (['rimi', 'coop'] as const).flatMap((store) =>
    INGREDIENTS.filter(([, , , , flag]) => flag !== 'always').map(([id, , , size]) => ({
      id: `${store}-${id}`, ingredientId: id, store, size, priceCents: null, priceDate: null,
    })),
  )
}

const items = (amounts: Record<string, number>) =>
  Object.entries({ ...amounts, maitseained: 1 }).map(([ingredientId, amount]) => ({ ingredientId, amount }))

/** One portion each, hob or microwave only. */
const RECIPES: Omit<Recipe, 'estimated' | 'archived'>[] = [
  {
    id: 'kanapasta', name: 'Kanapasta tomatikastmes', kcal: 1010, protein: 75, minutes: 25,
    ingredients: items({ pasta: 150, kanafilee: 200, tomatid: 200, sibul: 50, juust: 30, oli: 10 }),
    steps: 'Keeda pasta.\nPruunista tükeldatud kana ja sibul õlis, umbes 8 min.\nLisa tomatid ja maitseained, hauta 8 min.\nSega pastaga ja riivi peale juust.',
  },
  {
    id: 'bolognese', name: 'Pasta hakklihakastmega', kcal: 1020, protein: 51, minutes: 30,
    ingredients: items({ pasta: 140, hakkliha: 180, tomatid: 200, sibul: 50, porgand: 50 }),
    steps: 'Pruunista hakkliha kuival pannil.\nLisa hakitud sibul ja riivitud porgand, prae 5 min.\nLisa tomatid ja maitseained, hauta 15 min.\nKeeda samal ajal pasta ja sega kokku.',
  },
  {
    id: 'praeriis', name: 'Praetud riis kana ja munaga', kcal: 970, protein: 65, minutes: 30,
    ingredients: items({ riis: 130, kanafilee: 180, munad: 2, porgand: 80, sibul: 50, oli: 15 }),
    steps: 'Keeda riis ja lase aurul ära minna.\nPrae kanatükid läbi ja tõsta kõrvale.\nPrae sibul ja porgand, lükka servale ja klopi munad pannile.\nLisa riis ja kana, prae 3 min.',
  },
  {
    id: 'chili', name: 'Chili con carne riisiga', kcal: 980, protein: 48, minutes: 35,
    ingredients: items({ riis: 110, hakkliha: 160, oad: 120, tomatid: 200, sibul: 50 }),
    steps: 'Pruunista hakkliha ja sibul.\nLisa tomatid, oad, tšilli ja köömned.\nHauta 20 min.\nKeeda samal ajal riis.',
  },
  {
    id: 'laatsekaste', name: 'Läätsekaste riisi ja munadega', kcal: 1090, protein: 48, minutes: 30,
    ingredients: items({ riis: 120, laatsed: 100, munad: 2, tomatid: 150, sibul: 50, oli: 15 }),
    steps: 'Prae sibul õlis koos karripulbriga.\nLisa loputatud läätsed, tomatid ja 300 ml vett, keeda 18 min.\nKeeda riis ja munad.\nServeeri poolitatud munadega.',
  },
  {
    id: 'tatrapann', name: 'Tatar hakklihaga', kcal: 1010, protein: 50, minutes: 25,
    ingredients: items({ tatar: 130, hakkliha: 180, sibul: 50, porgand: 80, hapukoor: 40 }),
    steps: 'Keeda tatar.\nPruunista hakkliha, lisa sibul ja riivitud porgand, prae 8 min.\nSega tatar juurde ja maitsesta.\nServeeri hapukoorega.',
  },
  {
    id: 'tuunikalapasta', name: 'Tuunikalapasta', kcal: 960, protein: 60, minutes: 15,
    ingredients: items({ pasta: 160, tuunikala: 120, hapukoor: 60, juust: 40, sibul: 50 }),
    steps: 'Keeda pasta ja jäta tass keeduvett alles.\nPehmenda sibul pannil.\nLisa tuunikala, hapukoor ja veidi keeduvett.\nSega pasta ja juustuga.',
  },
  {
    id: 'kartulipann', name: 'Kartulipann muna ja juustuga', kcal: 1000, protein: 50, minutes: 30,
    ingredients: items({ kartul: 500, munad: 4, juust: 50, sibul: 50, oli: 15 }),
    steps: 'Küpseta kartuleid mikrolaineahjus 6 min, siis lõika kuubikuteks.\nPrae kartul ja sibul õlis kuldseks, umbes 10 min.\nVala peale lahtiklopitud munad ja juust.\nKata kaanega ja küpseta 5 min.',
  },
  {
    id: 'kanakaste', name: 'Kartulipuder kanakastmega', kcal: 1030, protein: 67, minutes: 35,
    ingredients: items({ kartul: 500, kanafilee: 220, hapukoor: 100, piim: 100, sibul: 50, oli: 15 }),
    steps: 'Keeda kartulid pehmeks ja tambi piimaga pudruks.\nPrae kanatükid ja sibul õlis läbi.\nLisa hapukoor ja veidi vett, kuumuta 3 min.\nServeeri kaste pudruga.',
  },
  {
    id: 'kapsapada', name: 'Kapsa-hakklihapada kartulitega', kcal: 930, protein: 45, minutes: 40,
    ingredients: items({ kapsas: 300, hakkliha: 200, kartul: 350, sibul: 50, oli: 10 }),
    steps: 'Pruunista hakkliha ja sibul õlis.\nLisa ribadeks lõigatud kapsas ja 150 ml vett.\nHauta kaane all 25 min.\nKeeda samal ajal kartulid.',
  },
  {
    id: 'tortillad', name: 'Tortillad kana ja ubadega', kcal: 1070, protein: 78, minutes: 20,
    ingredients: items({ tortilla: 3, kanafilee: 180, oad: 120, juust: 40, tomatid: 100 }),
    steps: 'Prae kanaribad tšilli ja köömnetega läbi.\nLisa oad ja tomatid, kuumuta 5 min.\nSoojenda tortillad kuival pannil.\nTäida ja lisa juust.',
  },
  {
    id: 'kanakarri', name: 'Kana-kikerhernekarri riisiga', kcal: 970, protein: 57, minutes: 30,
    ingredients: items({ riis: 120, kanafilee: 160, kikerherned: 120, tomatid: 150, hapukoor: 50, oli: 10 }),
    steps: 'Prae kanatükid õlis karripulbriga.\nLisa tomatid ja kikerherned, hauta 12 min.\nKeeda samal ajal riis.\nSega hapukoor kastmesse ja serveeri.',
  },
]
