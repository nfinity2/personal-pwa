import type { Meal } from './db/schema'

export const MEALS: { value: Meal; label: string }[] = [
  { value: 'breakfast', label: 'Hommik' },
  { value: 'dinner', label: 'Õhtu' },
  { value: 'snack', label: 'Vahepala' },
]

export type Level = 'low' | 'medium' | 'high'

const MEDIUM_KCAL = 500
const HIGH_KCAL = 900

export const LEVELS: { value: Level; label: string }[] = [
  { value: 'low', label: `Vähe kaloreid, alla ${MEDIUM_KCAL}` },
  { value: 'medium', label: `Keskmiselt, ${MEDIUM_KCAL}–${HIGH_KCAL - 1}` },
  { value: 'high', label: `Palju kaloreid, vähemalt ${HIGH_KCAL}` },
]

export const levelOf = (kcal: number): Level =>
  kcal < MEDIUM_KCAL ? 'low' : kcal < HIGH_KCAL ? 'medium' : 'high'
