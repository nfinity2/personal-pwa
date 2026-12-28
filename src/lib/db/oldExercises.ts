import type { Row } from './schema'

/**
 * Exercises that versions 2 and 3 filled in on their own, by day. The id was
 * the day and the position, for example "chest-0".
 */
const SEEDED: Record<string, string[]> = {
  chest: [
    'Lamades surumine kangiga', 'Kaldpingil surumine hantlitega', 'Lendamine plokkidel', 'Triitseps plokil',
  ],
  back: [
    'Ploki allatõmme', 'Sõudmine istudes', 'Sõudmine hantliga', 'Tõmme näole plokil', 'Biitseps hantlitega',
  ],
  lower: [
    'Kükk kangiga', 'Rumeenia jõutõmme', 'Jalapress', 'Bulgaaria kükk hantlitega', 'Säärelihased jalapressil',
  ],
  upper: [
    'Õlgadelt surumine hantlitega', 'Ploki allatõmme kitsa haardega', 'Kaldpingil surumine kangiga', 'Külgtõsted hantlitega', 'Biitseps plokil', 'Triitseps pea kohal plokil',
  ],
  'ppl-push': [
    'Lamades surumine kangiga', 'Õlgadelt surumine hantlitega', 'Külgtõsted hantlitega', 'Triitseps plokil',
  ],
  'ppl-pull': [
    'Ploki allatõmme', 'Sõudmine istudes', 'Tõmme näole plokil', 'Biitseps hantlitega',
  ],
  'ppl-legs': [
    'Kükk kangiga', 'Rumeenia jõutõmme', 'Jalapress', 'Säärelihased jalapressil',
  ],
  'full-a': [
    'Kükk kangiga', 'Lamades surumine kangiga', 'Sõudmine istudes', 'Külgtõsted hantlitega',
  ],
  'full-b': [
    'Rumeenia jõutõmme', 'Õlgadelt surumine hantlitega', 'Ploki allatõmme', 'Biitseps hantlitega',
  ],
  'home-a': [
    'Kätekõverdused', 'Kükk', 'Kitsa haardega kätekõverdused', 'Kõhulihased',
  ],
  'home-b': [
    'Väljaasted', 'Tuharasild', 'Jalad kõrgemal kätekõverdused', 'Seljatõsted kõhuli',
  ],
}

const seededNames = new Map<string, string>(
  Object.entries(SEEDED).flatMap(([day, names]) => names.map((name, i) => [`${day}-${i}`, name] as const)),
)

/** Drops ready-made exercises that the user never logged or renamed. */
export function withoutUnusedSeeds(exercises: Row[], setLogs: Row[]): Row[] {
  const logged = new Set(setLogs.map((s) => s.exerciseId))
  return exercises.filter((e) => logged.has(e.id) || seededNames.get(e.id as string) !== e.name)
}

const SEEDED_DAYS: Record<string, string> = {
  chest: 'Rind', back: 'Selg', lower: 'Alakeha', upper: 'Ülakeha',
  'ppl-push': 'Surumine', 'ppl-pull': 'Tõmme', 'ppl-legs': 'Jalad',
  'full-a': 'Päev A', 'full-b': 'Päev B', 'home-a': 'Päev A', 'home-b': 'Päev B',
}

/** Version 3 days in the version 4 shape, without the ready-made ones unless the user renamed them. */
export function convertDays(days: Row[], exercises: Row[]): Row[] {
  return days.filter((d) => !d.archived && SEEDED_DAYS[d.id as string] !== d.name).map((d) => ({
    id: d.id,
    name: d.name,
    exerciseIds: exercises.filter((e) => e.day === d.id && !e.archived)
      .sort((a, b) => (a.order as number) - (b.order as number)).map((e) => e.id),
  }))
}
