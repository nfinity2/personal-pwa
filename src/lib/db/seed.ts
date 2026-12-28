import { localDate } from '../dates'
import type { Ingredient, Package, PantryItem, Recipe, Row } from './schema'

/**
 * First-run contents. Prices are always null: only the user enters prices.
 * Package sizes and nutrition are estimates that the user can edit.
 */
export function seedRows(): Record<string, Row[]> {
  return {
    ingredients: INGREDIENTS.map(([id, name, unit, , flag]) => ({
      id, name, unit, always: flag === 'always', fresh: flag === 'fresh',
    })) satisfies Ingredient[],
    packages: packages(),
    pantry: [{ ingredientId: 'oli', amount: 500, updated: localDate() }] satisfies PantryItem[],
    recipes: RECIPES.map((r) => ({ ...r, estimated: true, archived: false })) satisfies Recipe[],
  } as unknown as Record<string, Row[]>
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
  ['kaerahelbed', 'Kaerahelbed', 'g', 500],
  ['rukkileib', 'Rukkileib', 'g', 500],
  ['kohupiim', 'Maitsestamata kohupiim', 'g', 200, 'fresh'],
  ['jogurt', 'Maitsestamata jogurt', 'g', 1000, 'fresh'],
  ['banaan', 'Banaan', 'tk', 1, 'fresh'],
  ['oun', 'Õun', 'tk', 1],
  ['pahklivoi', 'Maapähklivõi', 'g', 350],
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

/** Without salt and spices. */
const unseasoned = (amounts: Record<string, number>): Recipe['ingredients'] =>
  Object.entries(amounts).map(([ingredientId, amount]) => ({ ingredientId, amount }))

/** One portion each, hob or microwave only. */
const RECIPES: Omit<Recipe, 'estimated' | 'archived'>[] = [
  {
    id: 'kanapasta', name: 'Kanapasta tomatikastmes', meal: 'dinner', kcal: 1010, protein: 75, minutes: 25,
    ingredients: items({ pasta: 150, kanafilee: 200, tomatid: 200, sibul: 50, juust: 30, oli: 10 }),
    steps: 'Keeda pasta.\nPruunista tükeldatud kana ja sibul õlis, umbes 8 min.\nLisa tomatid ja maitseained, hauta 8 min.\nSega pastaga ja riivi peale juust.',
  },
  {
    id: 'bolognese', name: 'Pasta hakklihakastmega', meal: 'dinner', kcal: 1020, protein: 51, minutes: 30,
    ingredients: items({ pasta: 140, hakkliha: 180, tomatid: 200, sibul: 50, porgand: 50 }),
    steps: 'Pruunista hakkliha kuival pannil.\nLisa hakitud sibul ja riivitud porgand, prae 5 min.\nLisa tomatid ja maitseained, hauta 15 min.\nKeeda samal ajal pasta ja sega kokku.',
  },
  {
    id: 'praeriis', name: 'Praetud riis kana ja munaga', meal: 'dinner', kcal: 970, protein: 65, minutes: 30,
    ingredients: items({ riis: 130, kanafilee: 180, munad: 2, porgand: 80, sibul: 50, oli: 15 }),
    steps: 'Keeda riis ja lase aurul ära minna.\nPrae kanatükid läbi ja tõsta kõrvale.\nPrae sibul ja porgand, lükka servale ja klopi munad pannile.\nLisa riis ja kana, prae 3 min.',
  },
  {
    id: 'chili', name: 'Chili con carne riisiga', meal: 'dinner', kcal: 980, protein: 48, minutes: 35,
    ingredients: items({ riis: 110, hakkliha: 160, oad: 120, tomatid: 200, sibul: 50 }),
    steps: 'Pruunista hakkliha ja sibul.\nLisa tomatid, oad, tšilli ja köömned.\nHauta 20 min.\nKeeda samal ajal riis.',
  },
  {
    id: 'laatsekaste', name: 'Läätsekaste riisi ja munadega', meal: 'dinner', kcal: 1090, protein: 48, minutes: 30,
    ingredients: items({ riis: 120, laatsed: 100, munad: 2, tomatid: 150, sibul: 50, oli: 15 }),
    steps: 'Prae sibul õlis koos karripulbriga.\nLisa loputatud läätsed, tomatid ja 300 ml vett, keeda 18 min.\nKeeda riis ja munad.\nServeeri poolitatud munadega.',
  },
  {
    id: 'tatrapann', name: 'Tatar hakklihaga', meal: 'dinner', kcal: 1010, protein: 50, minutes: 25,
    ingredients: items({ tatar: 130, hakkliha: 180, sibul: 50, porgand: 80, hapukoor: 40 }),
    steps: 'Keeda tatar.\nPruunista hakkliha, lisa sibul ja riivitud porgand, prae 8 min.\nSega tatar juurde ja maitsesta.\nServeeri hapukoorega.',
  },
  {
    id: 'tuunikalapasta', name: 'Tuunikalapasta', meal: 'dinner', kcal: 960, protein: 60, minutes: 15,
    ingredients: items({ pasta: 160, tuunikala: 120, hapukoor: 60, juust: 40, sibul: 50 }),
    steps: 'Keeda pasta ja jäta tass keeduvett alles.\nPehmenda sibul pannil.\nLisa tuunikala, hapukoor ja veidi keeduvett.\nSega pasta ja juustuga.',
  },
  {
    id: 'kartulipann', name: 'Kartulipann muna ja juustuga', meal: 'dinner', kcal: 1000, protein: 50, minutes: 30,
    ingredients: items({ kartul: 500, munad: 4, juust: 50, sibul: 50, oli: 15 }),
    steps: 'Küpseta kartuleid mikrolaineahjus 6 min, siis lõika kuubikuteks.\nPrae kartul ja sibul õlis kuldseks, umbes 10 min.\nVala peale lahtiklopitud munad ja juust.\nKata kaanega ja küpseta 5 min.',
  },
  {
    id: 'kanakaste', name: 'Kartulipuder kanakastmega', meal: 'dinner', kcal: 1030, protein: 67, minutes: 35,
    ingredients: items({ kartul: 500, kanafilee: 220, hapukoor: 100, piim: 100, sibul: 50, oli: 15 }),
    steps: 'Keeda kartulid pehmeks ja tambi piimaga pudruks.\nPrae kanatükid ja sibul õlis läbi.\nLisa hapukoor ja veidi vett, kuumuta 3 min.\nServeeri kaste pudruga.',
  },
  {
    id: 'kapsapada', name: 'Kapsa-hakklihapada kartulitega', meal: 'dinner', kcal: 930, protein: 45, minutes: 40,
    ingredients: items({ kapsas: 300, hakkliha: 200, kartul: 350, sibul: 50, oli: 10 }),
    steps: 'Pruunista hakkliha ja sibul õlis.\nLisa ribadeks lõigatud kapsas ja 150 ml vett.\nHauta kaane all 25 min.\nKeeda samal ajal kartulid.',
  },
  {
    id: 'tortillad', name: 'Tortillad kana ja ubadega', meal: 'dinner', kcal: 1070, protein: 78, minutes: 20,
    ingredients: items({ tortilla: 3, kanafilee: 180, oad: 120, juust: 40, tomatid: 100 }),
    steps: 'Prae kanaribad tšilli ja köömnetega läbi.\nLisa oad ja tomatid, kuumuta 5 min.\nSoojenda tortillad kuival pannil.\nTäida ja lisa juust.',
  },
  {
    id: 'kanakarri', name: 'Kana-kikerhernekarri riisiga', meal: 'dinner', kcal: 970, protein: 57, minutes: 30,
    ingredients: items({ riis: 120, kanafilee: 160, kikerherned: 120, tomatid: 150, hapukoor: 50, oli: 10 }),
    steps: 'Prae kanatükid õlis karripulbriga.\nLisa tomatid ja kikerherned, hauta 12 min.\nKeeda samal ajal riis.\nSega hapukoor kastmesse ja serveeri.',
  },
  {
    id: 'kohupiimakauss', name: 'Kohupiim õuna ja kaeraga', meal: 'breakfast', kcal: 350, protein: 33, minutes: 5,
    ingredients: unseasoned({ kohupiim: 200, oun: 1, kaerahelbed: 20 }),
    steps: 'Tükelda õun.\nSega kohupiima ja kaerahelvestega.\nLisa soovi korral kaneeli.',
  },
  {
    id: 'munapuder', name: 'Munapuder leivaga', meal: 'breakfast', kcal: 410, protein: 24, minutes: 10,
    ingredients: items({ munad: 3, rukkileib: 60, oli: 5 }),
    steps: 'Klopi munad soolaga lahti.\nKuumuta õli pannil keskmisel kuumusel.\nSega mune pannil, kuni need on hüübinud, umbes 4 min.\nServeeri leivaga.',
  },
  {
    id: 'kaerapuder', name: 'Kaerapuder banaani ja maapähklivõiga', meal: 'breakfast', kcal: 690, protein: 26, minutes: 10,
    ingredients: items({ kaerahelbed: 80, piim: 300, banaan: 1, pahklivoi: 20 }),
    steps: 'Keeda kaerahelbeid piimas segades umbes 5 min.\nSega juurde maapähklivõi.\nPane peale viilutatud banaan.',
  },
  {
    id: 'juustuomlett', name: 'Juustuomlett leivaga', meal: 'breakfast', kcal: 710, protein: 41, minutes: 15,
    ingredients: items({ munad: 3, juust: 50, piim: 50, rukkileib: 100, oli: 5 }),
    steps: 'Klopi munad piima ja soolaga lahti.\nVala kuumale õliga pannile ja kata kaanega, 5 min.\nRiivi peale juust ja murra omlett pooleks.\nKüpseta veel 2 min ja serveeri leivaga.',
  },
  {
    id: 'suurpuder', name: 'Suur kaerapuder ja keedumunad', meal: 'breakfast', kcal: 1000, protein: 49, minutes: 15,
    ingredients: items({ kaerahelbed: 120, piim: 400, banaan: 1, munad: 3 }),
    steps: 'Keeda mune 9 min.\nKeeda samal ajal kaerahelbeid piimas segades umbes 5 min.\nPane pudrule viilutatud banaan ja söö munad kõrvale.',
  },
  {
    id: 'laatsesupp', name: 'Läätsesupp porgandiga', meal: 'dinner', kcal: 450, protein: 24, minutes: 30,
    ingredients: items({ laatsed: 80, porgand: 100, sibul: 80, tomatid: 200, oli: 5 }),
    steps: 'Prae hakitud sibul ja porgand õlis 5 min.\nLisa loputatud läätsed, tomatid ja 500 ml vett.\nKeeda 20 min ja maitsesta.',
  },
  {
    id: 'kana-kapsapann', name: 'Kana kapsaga pannil', meal: 'dinner', kcal: 390, protein: 50, minutes: 25,
    ingredients: items({ kanafilee: 200, kapsas: 250, porgand: 100, oli: 8 }),
    steps: 'Prae kanaribad õlis läbi, umbes 8 min, ja tõsta kõrvale.\nPrae ribadeks lõigatud kapsast ja riivitud porgandit 10 min.\nLisa kana, maitsesta ja kuumuta 2 min.',
  },
  {
    id: 'kana-riis', name: 'Kana riisi ja porgandiga', meal: 'dinner', kcal: 730, protein: 55, minutes: 30,
    ingredients: items({ kanafilee: 200, riis: 100, porgand: 120, sibul: 60, oli: 10 }),
    steps: 'Keeda riis.\nPrae kanatükid õlis läbi, umbes 8 min.\nLisa sibul ja porgand, prae 6 min.\nServeeri riisiga.',
  },
  {
    id: 'tomati-tuunikala', name: 'Pasta tuunikala ja tomatiga', meal: 'dinner', kcal: 720, protein: 48, minutes: 20,
    ingredients: items({ pasta: 120, tuunikala: 120, tomatid: 200, sibul: 60, oli: 10 }),
    steps: 'Keeda pasta.\nPehmenda sibul õlis, lisa tomatid ja hauta 8 min.\nLisa tuunikala ja kuumuta 2 min.\nSega pastaga.',
  },
  {
    id: 'jogurt-oun', name: 'Jogurt õunaga', meal: 'snack', kcal: 200, protein: 8, minutes: 3,
    ingredients: unseasoned({ jogurt: 200, oun: 1 }),
    steps: 'Tükelda õun ja sega jogurtiga.',
  },
  {
    id: 'munad-porgand', name: 'Keedumunad ja porgand', meal: 'snack', kcal: 220, protein: 14, minutes: 12,
    ingredients: items({ munad: 2, porgand: 150 }),
    steps: 'Keeda mune 9 min ja jahuta külmas vees.\nLõika porgand kangideks.',
  },
  {
    id: 'pahklileivad', name: 'Maapähklivõileivad banaaniga', meal: 'snack', kcal: 620, protein: 19, minutes: 5,
    ingredients: unseasoned({ rukkileib: 120, pahklivoi: 40, banaan: 1 }),
    steps: 'Määri leibadele maapähklivõi.\nPane peale viilutatud banaan.',
  },
  {
    id: 'juustuleivad', name: 'Juustuleivad ja klaas piima', meal: 'snack', kcal: 620, protein: 31, minutes: 5,
    ingredients: unseasoned({ rukkileib: 120, juust: 60, piim: 250 }),
    steps: 'Pane leibadele juust.\nSoovi korral kuumuta mikrolaineahjus 30 s.\nJoo piim kõrvale.',
  },
  {
    id: 'kulmkaer', name: 'Külm kaer purgis', meal: 'snack', kcal: 1010, protein: 40, minutes: 5,
    ingredients: unseasoned({ kaerahelbed: 120, piim: 400, banaan: 1, pahklivoi: 40 }),
    steps: 'Sega purgis kaerahelbed, piim ja maapähklivõi.\nJäta ööseks külmkappi.\nLisa enne söömist viilutatud banaan.',
  },
]
