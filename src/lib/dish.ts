/**
 * Draws a recipe as a plate of its own ingredients. The colours are those of
 * the food, so they stay the same whatever theme the user picks.
 */
import type { Amount } from './db/schema'

type Shape = 'grain' | 'strand' | 'chunk' | 'round' | 'crumb' | 'egg' | 'slab' | 'dollop'

/** [shape, colour, second colour, marks for a usual amount, usual amount] */
const FOOD: Record<string, [Shape, string, string, number, number]> = {
  riis: ['grain', '#f7f1df', '', 70, 120], tatar: ['grain', '#8d6240', '', 80, 130],
  kuskuss: ['grain', '#ecc978', '', 90, 120], mais: ['grain', '#f3b827', '', 24, 100],
  laatsed: ['grain', '#df7b38', '', 60, 100], oad: ['grain', '#8f3029', '', 24, 120],
  kikerherned: ['round', '#dcb271', '', 20, 120], kaerahelbed: ['grain', '#dcc391', '', 60, 80],
  pasta: ['strand', '#efcf7c', '', 34, 150], nuudlid: ['strand', '#e8bb58', '', 40, 125],
  kanafilee: ['chunk', '#e0a765', '#f1cf9d', 11, 200], seafilee: ['chunk', '#c98a66', '#e6b998', 10, 200],
  tuunikala: ['chunk', '#cc9c86', '', 14, 120], sink: ['chunk', '#e58f8c', '#f3b5ae', 10, 80],
  hakkliha: ['crumb', '#80492c', '', 46, 180], raim: ['slab', '#a4aeb2', '#dfe4e2', 4, 200],
  viinerid: ['round', '#c65b40', '#e08a68', 9, 120], kartul: ['chunk', '#edcb68', '#f6e09a', 13, 400],
  porgand: ['round', '#ec8330', '#f5a352', 10, 80], paprika: ['slab', '#d43c2e', '#ec6a4f', 8, 1],
  kurk: ['round', '#4f8c3b', '#cfe5a6', 8, 1], kapsas: ['strand', '#bfd58a', '', 34, 250],
  seened: ['round', '#a98667', '#e6d8c4', 9, 125], sibul: ['strand', '#e9d9e4', '', 9, 50],
  juust: ['chunk', '#f6bf3d', '', 10, 50], munad: ['egg', '#fffdf6', '#f3a927', 1, 1],
  tortilla: ['slab', '#e3bd80', '#f2dab0', 1, 1], rukkileib: ['slab', '#5f3e29', '#83593b', 2, 80],
  banaan: ['round', '#f0dc93', '#e0c063', 9, 1], oun: ['slab', '#cb3b36', '#f8efcf', 7, 1],
  hapukoor: ['dollop', '#fffdf7', '', 1, 60], kodujuust: ['crumb', '#fffdf5', '', 34, 200],
  pahklivoi: ['dollop', '#b67b40', '', 1, 30], moos: ['dollop', '#a5203b', '', 1, 40],
  voi: ['dollop', '#f8d95f', '', 1, 10],
}

/** What fills the plate under everything else, the first match wins. */
const BASES: [needs: string[], colour: string][] = [
  [['kakao', 'piim'], '#94623f'], [['kaerahelbed', 'piim'], '#e7d3a6'], [['manna', 'piim'], '#f4e6bf'],
  [['kohupiim'], '#fffdf6'], [['jogurt'], '#fffdf6'], [['keefir'], '#fbf7ea'], [['tomatid'], '#c8452c'],
]

export interface DishPath {
  d: string
  color: string
  /** Drawn as a line of this width instead of a filled shape. */
  line?: number
}

export interface Dish {
  base: string | null
  paths: DishPath[]
}

/** The same recipe always looks the same. */
function randomFrom(text: string): () => number {
  let seed = 2166136261
  for (const c of text) seed = Math.imul(seed ^ c.charCodeAt(0), 16777619)
  return () => {
    seed = Math.imul(seed ^ (seed >>> 15), 2246822507) + 0x6d2b79f5
    return ((seed ^ (seed >>> 13)) >>> 0) / 4294967296
  }
}

const f = (n: number) => n.toFixed(1)

function ellipse(x: number, y: number, rx: number, ry: number, turn: number): string {
  rx *= SCALE
  ry *= SCALE
  const [dx, dy] = [Math.cos(turn) * rx, Math.sin(turn) * rx]
  const arc = `A${f(rx)} ${f(ry)} ${f((turn * 180) / Math.PI)} 1 0`
  return `M${f(x - dx)} ${f(y - dy)}${arc} ${f(x + dx)} ${f(y + dy)}${arc} ${f(x - dx)} ${f(y - dy)}Z`
}

function box(x: number, y: number, w: number, h: number, turn: number): string {
  const [c, s] = [Math.cos(turn) * SCALE, Math.sin(turn) * SCALE]
  const at = (a: number, b: number) => `${f(x + a * c - b * s)} ${f(y + a * s + b * c)}`
  return `M${at(-w, -h)}L${at(w, -h)}L${at(w, h)}L${at(-w, h)}Z`
}

const CENTER = 50
const FOOD_RADIUS = 33
/** Portions fill the plate, so every piece is drawn a bit larger than life. */
const SCALE = 1.3

/** Paths inside a 100 x 100 box with the plate in the middle. */
export function drawDish(id: string, ingredients: readonly Amount[]): Dish {
  const random = randomFrom(id)
  const has = (i: string) => ingredients.some((a) => a.ingredientId === i)
  const base = BASES.find(([needs]) => needs.every(has))?.[1] ?? null
  const porridge = base !== null && has('piim')
  const shown = ingredients.flatMap((a) => {
    const look = FOOD[a.ingredientId]
    // Porridge is already the base.
    return look && !(porridge && a.ingredientId === 'kaerahelbed') ? [{ look, amount: a.amount }] : []
  })
  const staple = (s: Shape) => (s === 'grain' || s === 'strand' ? 0 : s === 'dollop' ? 2 : s === 'egg' ? 3 : 1)
  shown.sort((a, b) => staple(a.look[0]) - staple(b.look[0]))

  const paths: DishPath[] = []
  const start = random() * Math.PI * 2
  shown.forEach(({ look: [shape, color, second, marks, usual], amount }, index) => {
    // The first staple covers the plate, everything else gets its own side of it.
    const wide = index === 0 && staple(shape) === 0
    const side = start + (index / Math.max(1, shown.length - (wide ? 1 : 0))) * Math.PI * 2
    const reach = wide || shown.length === 1 ? 0 : 15
    const [cx, cy] = [CENTER + Math.cos(side) * reach, CENTER + Math.sin(side) * reach]
    const spread = wide ? FOOD_RADIUS - 3 : shown.length === 1 ? 24 : 17
    const count = Math.max(1, Math.min(marks * 1.8, Math.round((marks * amount * (marks > 1 ? 1.25 : 1)) / usual)))
    let [outer, inner] = ['', '']
    for (let i = 0; i < count; i++) {
      const [angle, far] = [random() * Math.PI * 2, Math.sqrt(random()) * spread]
      let [x, y] = [cx + Math.cos(angle) * far, cy + Math.sin(angle) * far]
      const off = Math.hypot(x - CENTER, y - CENTER)
      const limit = FOOD_RADIUS - (shape === 'slab' || shape === 'egg' ? 7 : 3)
      if (off > limit) [x, y] = [CENTER + ((x - CENTER) * limit) / off, CENTER + ((y - CENTER) * limit) / off]
      const turn = random() * Math.PI
      if (shape === 'grain') outer += ellipse(x, y, 2, 1.1, turn)
      else if (shape === 'crumb') outer += ellipse(x, y, 1.6 + random() * 1.3, 1.4 + random(), turn)
      else if (shape === 'strand') {
        const [dx, dy] = [Math.cos(turn) * 9, Math.sin(turn) * 9]
        outer += `M${f(x - dx)} ${f(y - dy)}Q${f(x - dy)} ${f(y + dx)} ${f(x + dx * 0.8)} ${f(y + dy * 0.8)}`
      } else if (shape === 'chunk') {
        outer += box(x, y, 4, 3, turn)
        if (second) inner += box(x - 0.6, y - 0.6, 2.4, 1.4, turn)
      } else if (shape === 'round') {
        outer += ellipse(x, y, 4, 3.8, turn)
        if (second) inner += ellipse(x, y, 2.8, 2.6, turn)
      } else if (shape === 'slab') {
        outer += ellipse(x, y, 10, 4.4, turn)
        if (second) inner += ellipse(x, y, 7.6, 2.4, turn)
      } else if (shape === 'dollop') outer += ellipse(x, y, 7, 6, turn)
      else {
        outer += ellipse(x, y, 8, 6.8, turn)
        inner += ellipse(x, y, 3.6, 3.6, turn)
      }
    }
    if (shape === 'strand') paths.push({ d: outer, color, line: 2.2 })
    else {
      paths.push({ d: outer, color })
      if (inner) paths.push({ d: inner, color: second })
    }
  })
  return { base, paths }
}
