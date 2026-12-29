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
  ['seafilee', 'Seafilee', 'g', 500, 'fresh'],
  ['viinerid', 'Viinerid', 'g', 500, 'fresh'],
  ['sink', 'Sink', 'g', 150, 'fresh'],
  ['raim', 'Räimefilee', 'g', 400, 'fresh'],
  ['seened', 'Šampinjonid', 'g', 250, 'fresh'],
  ['paprika', 'Paprika', 'tk', 1, 'fresh'],
  ['kurk', 'Kurk', 'tk', 1, 'fresh'],
  ['mais', 'Mais (nõrutatud)', 'g', 285],
  ['nuudlid', 'Munanuudlid', 'g', 250],
  ['kuskuss', 'Kuskuss', 'g', 500],
  ['manna', 'Manna', 'g', 500],
  ['kodujuust', 'Kodujuust', 'g', 200, 'fresh'],
  ['keefir', 'Keefir', 'ml', 1000, 'fresh'],
  ['voi', 'Või', 'g', 200],
  ['moos', 'Moos', 'g', 400],
  ['kakao', 'Kakaopulber', 'g', 200],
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
  {
    id: 'kana-nuudlid', name: 'Kananuudlid paprikaga', meal: 'dinner', kcal: 940, protein: 70, minutes: 20,
    ingredients: items({ nuudlid: 125, kanafilee: 200, paprika: 1, porgand: 80, munad: 1, oli: 15 }),
    steps: 'Keeda nuudlid ja nõruta.\nPrae kanaribad õlis läbi, umbes 8 min.\nLisa paprika- ja porgandiribad, prae 4 min.\nLükka toit servale, klopi muna pannile ja sega nuudlitega.',
  },
  {
    id: 'sea-tatar', name: 'Seafilee tatra ja seentega', meal: 'dinner', kcal: 930, protein: 66, minutes: 30,
    ingredients: items({ tatar: 130, seafilee: 200, seened: 125, sibul: 50, hapukoor: 60, oli: 10 }),
    steps: 'Keeda tatar.\nPrae sealihatükid õlis läbi, umbes 8 min, ja tõsta kõrvale.\nPrae seened ja sibul pruuniks.\nLisa liha ja hapukoor, kuumuta 2 min ja serveeri tatraga.',
  },
  {
    id: 'viineripasta', name: 'Viineripasta tomatikastmes', meal: 'dinner', kcal: 940, protein: 38, minutes: 20,
    ingredients: items({ pasta: 140, viinerid: 120, tomatid: 200, sibul: 50, juust: 20 }),
    steps: 'Keeda pasta.\nPrae viineriviilud ja sibul kuldseks.\nLisa tomatid ja hauta 8 min.\nSega pastaga ja riivi peale juust.',
  },
  {
    id: 'kuskussikauss', name: 'Kuskuss kana ja kikerhernestega', meal: 'dinner', kcal: 1000, protein: 70, minutes: 20,
    ingredients: items({ kuskuss: 130, kanafilee: 180, kikerherned: 120, paprika: 1, kurk: 1, oli: 10 }),
    steps: 'Vala kuskussile 200 ml keeva vett ja jäta kaane alla 5 min.\nPrae kanatükid õlis läbi, umbes 8 min.\nKuumuta kikerherned samal pannil.\nSega kuskussi, kana, paprika ja kurgiga.',
  },
  {
    id: 'kodukotlet', name: 'Hakklihakotletid kartuliga', meal: 'dinner', kcal: 1050, protein: 54, minutes: 35,
    ingredients: items({ hakkliha: 200, munad: 1, kartul: 500, kurk: 1, oli: 10 }),
    steps: 'Sega hakkliha, muna ja maitseained, vormi 4 kotletti.\nPrae kotlette kaane all 6 min kummaltki poolt, kuni need on läbi küpsed.\nKeeda samal ajal kartulid.\nServeeri kurgiga.',
  },
  {
    id: 'raimekartul', name: 'Praetud räim kartuliga', meal: 'dinner', kcal: 980, protein: 56, minutes: 30,
    ingredients: items({ raim: 250, kartul: 500, hapukoor: 60, kurk: 1, oli: 12 }),
    steps: 'Keeda kartulid.\nMaitsesta räimed ja prae õlis 3 min kummaltki poolt.\nSega hapukoorest ja hakitud kurgist kaste.',
  },
  {
    id: 'seenepasta', name: 'Kana-seenepasta', meal: 'dinner', kcal: 990, protein: 66, minutes: 25,
    ingredients: items({ pasta: 150, kanafilee: 180, seened: 125, hapukoor: 80, sibul: 50, oli: 5 }),
    steps: 'Keeda pasta.\nPrae kana ja sibul õlis läbi.\nLisa viilutatud seened ja prae 6 min.\nSega hapukoore ja pastaga.',
  },
  {
    id: 'mehhikoriis', name: 'Hakklihariis ubade ja maisiga', meal: 'dinner', kcal: 990, protein: 49, minutes: 30,
    ingredients: items({ riis: 110, hakkliha: 150, oad: 120, mais: 100, tomatid: 150 }),
    steps: 'Pruunista hakkliha.\nLisa riis, tomatid ja 250 ml vett.\nHauta kaane all 18 min.\nSega juurde oad ja mais, kuumuta 3 min.',
  },
  {
    id: 'hakklihatortilla', name: 'Tortillad hakkliha ja maisiga', meal: 'dinner', kcal: 1080, protein: 51, minutes: 20,
    ingredients: items({ tortilla: 3, hakkliha: 150, mais: 80, tomatid: 100, juust: 20 }),
    steps: 'Pruunista hakkliha tšilliga.\nLisa tomatid ja mais, hauta 8 min.\nSoojenda tortillad kuival pannil.\nTäida ja lisa juust.',
  },
  {
    id: 'tatar-kana', name: 'Tatrakauss kana ja munaga', meal: 'dinner', kcal: 940, protein: 71, minutes: 25,
    ingredients: items({ tatar: 130, kanafilee: 180, munad: 2, porgand: 80, oli: 12 }),
    steps: 'Keeda tatar ja munad.\nPrae kanatükid õlis läbi, umbes 8 min.\nLisa riivitud porgand ja prae 3 min.\nPane kõik kaussi ja lisa poolitatud munad.',
  },
  {
    id: 'munakarri', name: 'Munakarri riisiga', meal: 'dinner', kcal: 980, protein: 40, minutes: 25,
    ingredients: items({ riis: 130, munad: 4, tomatid: 200, sibul: 80, hapukoor: 40, oli: 5 }),
    steps: 'Keeda riis ja munad.\nPrae sibul õlis karripulbriga.\nLisa tomatid ja hauta 8 min.\nLisa hapukoor ja poolitatud munad.',
  },
  {
    id: 'singimakaronid', name: 'Juustune singipasta', meal: 'dinner', kcal: 970, protein: 53, minutes: 15,
    ingredients: items({ pasta: 160, sink: 100, juust: 50, piim: 100, voi: 8 }),
    steps: 'Keeda pasta ja nõruta.\nSega kuuma pasta hulka või, piim ja riivitud juust.\nLisa singiribad ja kuumuta 2 min segades.',
  },
  {
    id: 'laatsebolognese', name: 'Läätsebolognese', meal: 'dinner', kcal: 950, protein: 40, minutes: 35,
    ingredients: items({ pasta: 140, laatsed: 80, tomatid: 200, porgand: 80, sibul: 50, oli: 8 }),
    steps: 'Prae sibul ja riivitud porgand õlis 5 min.\nLisa loputatud läätsed, tomatid ja 250 ml vett.\nHauta 20 min.\nKeeda pasta ja sega kokku.',
  },
  {
    id: 'kikerhernepasta', name: 'Pasta kikerherneste ja paprikaga', meal: 'dinner', kcal: 940, protein: 38, minutes: 20,
    ingredients: items({ pasta: 150, kikerherned: 150, tomatid: 200, paprika: 1, juust: 20, oli: 5 }),
    steps: 'Keeda pasta.\nPrae paprika õlis 4 min.\nLisa tomatid ja kikerherned, hauta 8 min.\nSega pastaga ja lisa juust.',
  },
  {
    id: 'sea-riis', name: 'Magushapu sealiha riisiga', meal: 'dinner', kcal: 960, protein: 58, minutes: 30,
    ingredients: items({ riis: 140, seafilee: 200, paprika: 1, porgand: 80, tomatid: 150, moos: 15, oli: 12 }),
    steps: 'Keeda riis.\nPrae sealihatükid õlis läbi, umbes 8 min.\nLisa paprika ja porgand, prae 5 min.\nLisa tomatid ja moos, hauta 5 min.',
  },
  {
    id: 'hakkliha-nuudlid', name: 'Hakklihanuudlid kapsaga', meal: 'dinner', kcal: 920, protein: 46, minutes: 20,
    ingredients: items({ nuudlid: 125, hakkliha: 160, kapsas: 150, porgand: 80, oli: 5 }),
    steps: 'Keeda nuudlid.\nPruunista hakkliha.\nLisa õli, kapsaribad ja porgand, prae 8 min.\nSega nuudlitega ja maitsesta.',
  },
  {
    id: 'omlettkartul', name: 'Kartuliomlett singiga', meal: 'dinner', kcal: 940, protein: 57, minutes: 30,
    ingredients: items({ kartul: 450, munad: 4, sink: 80, juust: 30, oli: 10 }),
    steps: 'Küpseta kartuleid mikrolaineahjus 6 min ja viiluta.\nPrae kartulid õlis kuldseks.\nLisa sink, vala peale lahtiklopitud munad.\nKata kaanega ja küpseta 6 min, lõpus lisa juust.',
  },
  {
    id: 'oa-riis', name: 'Oad riisi ja munaga', meal: 'dinner', kcal: 940, protein: 39, minutes: 25,
    ingredients: items({ riis: 130, oad: 180, tomatid: 150, munad: 2, sibul: 50, oli: 8 }),
    steps: 'Keeda riis.\nPrae sibul õlis, lisa oad ja tomatid, hauta 10 min.\nPrae munad eraldi.\nServeeri munad riisi ja ubade peal.',
  },
  {
    id: 'tuunikalariis', name: 'Tuunikalariis maisiga', meal: 'dinner', kcal: 670, protein: 43, minutes: 20,
    ingredients: items({ riis: 100, tuunikala: 120, mais: 100, kurk: 1, hapukoor: 30 }),
    steps: 'Keeda riis ja jahuta veidi.\nSega tuunikala, mais ja hakitud kurk.\nLisa hapukoor ja riis.',
  },
  {
    id: 'kanasupp', name: 'Kana-nuudlisupp', meal: 'dinner', kcal: 580, protein: 53, minutes: 30,
    ingredients: items({ kanafilee: 180, nuudlid: 60, porgand: 100, sibul: 50, kartul: 150 }),
    steps: 'Keeda kanatükke, porgandit, sibulat ja kartulit 800 ml vees 18 min.\nLisa nuudlid ja keeda 4 min.\nMaitsesta ja kontrolli, et kana on läbi küps.',
  },
  {
    id: 'hernetaoline', name: 'Oasupp viineriga', meal: 'dinner', kcal: 530, protein: 29, minutes: 25,
    ingredients: items({ oad: 200, viinerid: 80, tomatid: 200, porgand: 100, sibul: 50 }),
    steps: 'Prae viineriviilud ja sibul potis.\nLisa porgand, tomatid ja 400 ml vett.\nKeeda 12 min.\nLisa oad ja kuumuta 5 min.',
  },
  {
    id: 'kartulisalat', name: 'Soe kartulisalat munaga', meal: 'dinner', kcal: 690, protein: 35, minutes: 30,
    ingredients: items({ kartul: 400, munad: 2, kurk: 1, hapukoor: 60, sink: 60 }),
    steps: 'Keeda kartulid ja munad.\nTükelda kõik.\nSega hapukoore ja maitseainetega.',
  },
  {
    id: 'kana-kuskuss', name: 'Tomatine kana kuskussiga', meal: 'dinner', kcal: 620, protein: 56, minutes: 20,
    ingredients: items({ kanafilee: 180, kuskuss: 80, tomatid: 200, paprika: 1, oli: 5 }),
    steps: 'Prae kanatükid õlis läbi, umbes 8 min.\nLisa paprika ja tomatid, hauta 8 min.\nVala kuskussile keev vesi ja jäta 5 min seisma.',
  },
  {
    id: 'sea-kapsas', name: 'Hautatud kapsas sealihaga', meal: 'dinner', kcal: 570, protein: 49, minutes: 40,
    ingredients: items({ seafilee: 180, kapsas: 300, porgand: 80, sibul: 50, kartul: 200, oli: 10 }),
    steps: 'Prae sealihatükid õlis.\nLisa kapsas, porgand, sibul ja 150 ml vett.\nHauta kaane all 25 min.\nKeeda kartulid kõrvale.',
  },
  {
    id: 'kikerhernekarri', name: 'Kikerhernekarri riisiga', meal: 'dinner', kcal: 710, protein: 22, minutes: 25,
    ingredients: items({ riis: 80, kikerherned: 180, tomatid: 200, sibul: 60, hapukoor: 40, oli: 5 }),
    steps: 'Prae sibul õlis karripulbriga.\nLisa tomatid ja kikerherned, hauta 12 min.\nKeeda riis.\nSega kastmesse hapukoor.',
  },
  {
    id: 'seeneomlett', name: 'Seeneomlett salatiga', meal: 'dinner', kcal: 600, protein: 41, minutes: 15,
    ingredients: items({ munad: 4, seened: 125, juust: 30, kurk: 1, paprika: 1, oli: 8 }),
    steps: 'Prae seened õlis pruuniks.\nVala peale lahtiklopitud munad.\nKüpseta kaane all 5 min ja lisa juust.\nServeeri kurgi ja paprikaga.',
  },
  {
    id: 'viinerikapsas', name: 'Kapsas viineritega', meal: 'dinner', kcal: 580, protein: 24, minutes: 25,
    ingredients: items({ kapsas: 300, viinerid: 120, porgand: 100, tomatid: 100, rukkileib: 60 }),
    steps: 'Prae viinerid ja porgand.\nLisa kapsaribad ja 100 ml vett.\nHauta kaane all 15 min, lisa tomatid ja hauta 5 min.\nServeeri leivaga.',
  },
  {
    id: 'raimeleib', name: 'Praetud räim leivaga', meal: 'dinner', kcal: 680, protein: 44, minutes: 15,
    ingredients: items({ raim: 200, rukkileib: 100, hapukoor: 40, kurk: 1, oli: 8 }),
    steps: 'Maitsesta räimed ja prae õlis 3 min kummaltki poolt.\nMääri leivale hapukoor.\nLisa kurk ja räimed.',
  },
  {
    id: 'kana-seened', name: 'Kana seenekastmes', meal: 'dinner', kcal: 480, protein: 55, minutes: 25,
    ingredients: items({ kanafilee: 200, seened: 200, hapukoor: 50, sibul: 50, porgand: 100, oli: 5 }),
    steps: 'Prae kana õlis läbi.\nLisa sibul ja seened, prae 7 min.\nLisa hapukoor ja kuumuta 2 min.\nServeeri aurutatud porgandiga.',
  },
  {
    id: 'tomatisupp', name: 'Tomatisupp munaga', meal: 'dinner', kcal: 430, protein: 21, minutes: 20,
    ingredients: items({ tomatid: 400, sibul: 80, porgand: 80, munad: 2, hapukoor: 30, oli: 5 }),
    steps: 'Prae sibul ja porgand õlis 5 min.\nLisa tomatid ja 200 ml vett, keeda 12 min.\nKeeda munad eraldi.\nServeeri hapukoore ja munadega.',
  },
  {
    id: 'tuunikalasalat', name: 'Tuunikala-oasalat', meal: 'dinner', kcal: 420, protein: 43, minutes: 10,
    ingredients: items({ tuunikala: 120, oad: 120, kurk: 1, paprika: 1, oli: 8 }),
    steps: 'Nõruta tuunikala ja oad.\nTükelda kurk ja paprika.\nSega õli ja maitseainetega.',
  },
  {
    id: 'kapsasupp', name: 'Kapsasupp hakklihaga', meal: 'dinner', kcal: 370, protein: 24, minutes: 35,
    ingredients: items({ kapsas: 250, hakkliha: 100, porgand: 80, sibul: 50, tomatid: 100 }),
    steps: 'Pruunista hakkliha ja sibul potis.\nLisa kapsas, porgand, tomatid ja 700 ml vett.\nKeeda 25 min ja maitsesta.',
  },
  {
    id: 'munavokk', name: 'Köögiviljapann munadega', meal: 'dinner', kcal: 430, protein: 27, minutes: 20,
    ingredients: items({ kapsas: 200, paprika: 1, seened: 125, munad: 3, oli: 8 }),
    steps: 'Prae kapsas ja paprika õlis 8 min.\nLisa seened ja prae 5 min.\nKlopi munad pannile ja sega, kuni need on hüübinud.',
  },
  {
    id: 'sea-salat', name: 'Seafilee kurgi-paprikasalatiga', meal: 'dinner', kcal: 480, protein: 60, minutes: 20,
    ingredients: items({ seafilee: 200, kurk: 1, paprika: 1, kodujuust: 100, oli: 8 }),
    steps: 'Lõika liha viiludeks ja prae õlis läbi, umbes 4 min poolelt.\nTükelda kurk ja paprika.\nSega kodujuustuga ja serveeri lihaga.',
  },
  {
    id: 'mannapuder', name: 'Mannapuder moosiga', meal: 'breakfast', kcal: 480, protein: 19, minutes: 10,
    ingredients: unseasoned({ manna: 50, piim: 400, moos: 40 }),
    steps: 'Kuumuta piim keemiseni.\nLisa manna peene joana segades.\nKeeda 4 min segades ja lisa moos.',
  },
  {
    id: 'sokopuder', name: 'Šokolaadi-kaerapuder', meal: 'breakfast', kcal: 600, protein: 24, minutes: 10,
    ingredients: unseasoned({ kaerahelbed: 80, piim: 300, kakao: 10, banaan: 1 }),
    steps: 'Sega kaerahelbed, piim ja kakao potis.\nKeeda segades 5 min.\nLisa viilutatud banaan.',
  },
  {
    id: 'ounapuder', name: 'Õuna-kaneelipuder', meal: 'breakfast', kcal: 500, protein: 19, minutes: 10,
    ingredients: unseasoned({ kaerahelbed: 70, piim: 300, oun: 1 }),
    steps: 'Keeda kaerahelbeid ja tükeldatud õuna piimas 6 min.\nLisa kaneeli.',
  },
  {
    id: 'kodujuustuleib', name: 'Leib kodujuustu ja kurgiga', meal: 'breakfast', kcal: 420, protein: 28, minutes: 5,
    ingredients: items({ rukkileib: 100, kodujuust: 150, kurk: 1 }),
    steps: 'Määri leibadele kodujuust.\nLisa kurgiviilud ja pipar.',
  },
  {
    id: 'singileivad', name: 'Singi-juustuleivad munaga', meal: 'breakfast', kcal: 710, protein: 42, minutes: 12,
    ingredients: items({ rukkileib: 120, sink: 60, juust: 40, munad: 2, voi: 10 }),
    steps: 'Keeda mune 9 min.\nMääri leibadele või.\nLisa sink ja juust ning söö munad kõrvale.',
  },
  {
    id: 'tortillamuna', name: 'Hommikutortilla muna ja juustuga', meal: 'breakfast', kcal: 840, protein: 41, minutes: 10,
    ingredients: items({ tortilla: 2, munad: 3, juust: 40, paprika: 1, oli: 5 }),
    steps: 'Prae paprika õlis 3 min.\nKlopi munad pannile ja sega hüübimiseni.\nTäida tortillad muna ja juustuga.',
  },
  {
    id: 'suurtortilla', name: 'Suur hommikutortilla', meal: 'breakfast', kcal: 1000, protein: 52, minutes: 15,
    ingredients: items({ tortilla: 3, munad: 3, sink: 60, juust: 25, oli: 5 }),
    steps: 'Prae singiribad õlis.\nKlopi munad juurde ja sega hüübimiseni.\nTäida tortillad ja lisa juust.',
  },
  {
    id: 'kohupiimakoogid', name: 'Kohupiimakoogid moosiga', meal: 'breakfast', kcal: 550, protein: 41, minutes: 20,
    ingredients: unseasoned({ kohupiim: 200, munad: 1, manna: 40, moos: 30, voi: 10 }),
    steps: 'Sega kohupiim, muna ja manna, jäta 5 min seisma.\nVormi väikesed koogid.\nPrae võis 4 min kummaltki poolt.\nServeeri moosiga.',
  },
  {
    id: 'kaerakoogid', name: 'Banaani-kaerakoogid', meal: 'breakfast', kcal: 720, protein: 30, minutes: 15,
    ingredients: unseasoned({ kaerahelbed: 80, banaan: 1, munad: 2, pahklivoi: 20, oli: 5 }),
    steps: 'Suru banaan puruks ja sega munade ja kaerahelvestega.\nPrae väikesed koogid õlis 3 min kummaltki poolt.\nMääri peale maapähklivõi.',
  },
  {
    id: 'keefirikauss', name: 'Keefir kaera ja õunaga', meal: 'breakfast', kcal: 410, protein: 16, minutes: 5,
    ingredients: unseasoned({ keefir: 300, kaerahelbed: 50, oun: 1 }),
    steps: 'Sega keefir ja kaerahelbed.\nLisa tükeldatud õun.',
  },
  {
    id: 'jogurtikauss', name: 'Jogurtikauss banaani ja maapähklivõiga', meal: 'breakfast', kcal: 560, protein: 24, minutes: 5,
    ingredients: unseasoned({ jogurt: 300, kaerahelbed: 40, banaan: 1, pahklivoi: 20 }),
    steps: 'Sega jogurt ja kaerahelbed.\nLisa banaan ja maapähklivõi.',
  },
  {
    id: 'rammuskauss', name: 'Rammus kohupiimakauss', meal: 'breakfast', kcal: 930, protein: 64, minutes: 5,
    ingredients: unseasoned({ kohupiim: 300, kaerahelbed: 80, banaan: 1, pahklivoi: 30, moos: 25 }),
    steps: 'Sega kohupiim ja kaerahelbed.\nLisa banaan, maapähklivõi ja moos.',
  },
  {
    id: 'praemunad', name: 'Praemunad seente ja leivaga', meal: 'breakfast', kcal: 520, protein: 29, minutes: 12,
    ingredients: items({ munad: 3, seened: 125, rukkileib: 80, oli: 8 }),
    steps: 'Prae seened õlis pruuniks.\nLisa munad ja küpseta 4 min.\nServeeri leivaga.',
  },
  {
    id: 'kodujuustumuna', name: 'Kodujuust muna ja paprikaga', meal: 'breakfast', kcal: 400, protein: 40, minutes: 10,
    ingredients: items({ kodujuust: 200, munad: 2, paprika: 1 }),
    steps: 'Keeda mune 9 min.\nTükelda paprika.\nSega kodujuustuga ja lisa munad.',
  },
  {
    id: 'tatrapuder', name: 'Piimatatar banaaniga', meal: 'breakfast', kcal: 620, protein: 21, minutes: 20,
    ingredients: unseasoned({ tatar: 80, piim: 300, banaan: 1, voi: 10 }),
    steps: 'Keeda tatart vees 12 min ja nõruta.\nLisa piim ja kuumuta 3 min.\nLisa või ja banaan.',
  },
  {
    id: 'suurmanna', name: 'Suur mannapuder kakaoga', meal: 'breakfast', kcal: 970, protein: 40, minutes: 12,
    ingredients: unseasoned({ manna: 100, piim: 600, kakao: 10, banaan: 1, pahklivoi: 25 }),
    steps: 'Kuumuta piim kakaoga keemiseni.\nLisa manna segades ja keeda 5 min.\nLisa banaan ja maapähklivõi.',
  },
  {
    id: 'kodujuustuoun', name: 'Kodujuust õunaga', meal: 'snack', kcal: 280, protein: 26, minutes: 3,
    ingredients: unseasoned({ kodujuust: 200, oun: 1 }),
    steps: 'Tükelda õun ja sega kodujuustuga.',
  },
  {
    id: 'keefirbanaan', name: 'Keefir ja banaan', meal: 'snack', kcal: 310, protein: 14, minutes: 2,
    ingredients: unseasoned({ keefir: 400, banaan: 1 }),
    steps: 'Joo keefir ja söö banaan kõrvale.',
  },
  {
    id: 'kurgileib', name: 'Kurgileib võiga', meal: 'snack', kcal: 290, protein: 8, minutes: 5,
    ingredients: items({ rukkileib: 80, voi: 10, kurk: 1 }),
    steps: 'Määri leibadele või.\nLisa kurgiviilud ja sool.',
  },
  {
    id: 'singirullid', name: 'Singirullid kodujuustuga', meal: 'snack', kcal: 250, protein: 33, minutes: 5,
    ingredients: items({ sink: 100, kodujuust: 100, kurk: 1 }),
    steps: 'Määri singiviiludele kodujuust.\nLisa kurgikang ja keera rulli.',
  },
  {
    id: 'ounapahkel', name: 'Õun maapähklivõiga', meal: 'snack', kcal: 260, protein: 8, minutes: 3,
    ingredients: unseasoned({ oun: 1, pahklivoi: 30 }),
    steps: 'Lõika õun sektoriteks ja kasta maapähklivõisse.',
  },
  {
    id: 'kakao', name: 'Kuum kakao ja võileib', meal: 'snack', kcal: 530, protein: 28, minutes: 8,
    ingredients: unseasoned({ piim: 350, kakao: 15, rukkileib: 80, juust: 30 }),
    steps: 'Kuumuta piim kakaoga.\nPane leivale juust.',
  },
  {
    id: 'kohupiimamoos', name: 'Kohupiim moosiga', meal: 'snack', kcal: 330, protein: 38, minutes: 3,
    ingredients: unseasoned({ kohupiim: 250, moos: 40 }),
    steps: 'Sega kohupiim ja moos.',
  },
  {
    id: 'tortillajuust', name: 'Juustutortilla pannilt', meal: 'snack', kcal: 590, protein: 25, minutes: 8,
    ingredients: items({ tortilla: 2, juust: 60 }),
    steps: 'Puista juust tortilla ühele poolele.\nMurra kokku ja prae kuival pannil 2 min kummaltki poolt.',
  },
  {
    id: 'singitortilla', name: 'Singitortilla', meal: 'snack', kcal: 650, protein: 36, minutes: 8,
    ingredients: items({ tortilla: 2, sink: 80, juust: 40, kurk: 1 }),
    steps: 'Täida tortillad singi, juustu ja kurgiga.\nKeera rulli.',
  },
  {
    id: 'tuunikalaleivad', name: 'Tuunikalaleivad', meal: 'snack', kcal: 520, protein: 41, minutes: 8,
    ingredients: items({ rukkileib: 120, tuunikala: 120, hapukoor: 40, kurk: 1 }),
    steps: 'Sega tuunikala ja hapukoor.\nMääri leibadele ja lisa kurk.',
  },
  {
    id: 'kaerapallid', name: 'Kaerapallid maapähklivõiga', meal: 'snack', kcal: 620, protein: 22, minutes: 10,
    ingredients: unseasoned({ kaerahelbed: 80, pahklivoi: 40, moos: 30, kakao: 8 }),
    steps: 'Sega kõik ained ühtlaseks.\nVeereta pallid ja hoia 30 min külmkapis.',
  },
  {
    id: 'massijook', name: 'Kohupiima-kaerakauss ja piim', meal: 'snack', kcal: 1020, protein: 62, minutes: 5,
    ingredients: unseasoned({ kohupiim: 200, kaerahelbed: 100, piim: 300, pahklivoi: 30, banaan: 1 }),
    steps: 'Sega kohupiim, kaerahelbed ja 150 ml piima.\nLisa banaan ja maapähklivõi.\nJoo ülejäänud piim kõrvale.',
  },
  {
    id: 'suurleivad', name: 'Topeltvõileivad piimaga', meal: 'snack', kcal: 910, protein: 50, minutes: 8,
    ingredients: items({ rukkileib: 180, sink: 80, juust: 50, voi: 10, piim: 300 }),
    steps: 'Määri leibadele või.\nLisa sink ja juust, pane leivad kokku.\nJoo piim kõrvale.',
  },
  {
    id: 'munaleib', name: 'Munaleivad', meal: 'snack', kcal: 380, protein: 19, minutes: 12,
    ingredients: items({ munad: 2, rukkileib: 80, hapukoor: 20 }),
    steps: 'Keeda mune 9 min ja haki.\nSega hapukoorega ja määri leibadele.',
  },
  {
    id: 'porgandikikerherned', name: 'Praetud kikerherned porgandiga', meal: 'snack', kcal: 280, protein: 11, minutes: 12,
    ingredients: items({ kikerherned: 150, porgand: 100, oli: 5 }),
    steps: 'Nõruta ja kuivata kikerherned.\nPrae õlis krõbedaks, umbes 8 min.\nMaitsesta ja söö porgandiga.',
  },
]
