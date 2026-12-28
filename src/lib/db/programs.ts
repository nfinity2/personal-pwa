import type { Exercise, TrainingDay } from './schema'

type Kind = 'compound' | 'isolation'
type Row = [name: string, kind: Kind, incrementKg: number]

export interface Program {
  id: string
  name: string
  note: string
  /** Day ids are permanent: logged sets lead back to them. */
  days: { id: string; name: string; exercises: Row[] }[]
}

/** Ready-made programs. An increment of 0 means bodyweight. */
export const PROGRAMS: Program[] = [
  {
    id: 'split', name: 'Neli päeva', note: 'Rind, selg, alakeha ja ülakeha. Jõusaal.',
    days: [
      { id: 'chest', name: 'Rind', exercises: [
        ['Lamades surumine kangiga', 'compound', 2.5],
        ['Kaldpingil surumine hantlitega', 'compound', 2],
        ['Lendamine plokkidel', 'isolation', 2.5],
        ['Triitseps plokil', 'isolation', 2.5],
      ] },
      { id: 'back', name: 'Selg', exercises: [
        ['Ploki allatõmme', 'compound', 2.5],
        ['Sõudmine istudes', 'compound', 2.5],
        ['Sõudmine hantliga', 'compound', 2],
        ['Tõmme näole plokil', 'isolation', 2.5],
        ['Biitseps hantlitega', 'isolation', 1],
      ] },
      { id: 'lower', name: 'Alakeha', exercises: [
        ['Kükk kangiga', 'compound', 2.5],
        ['Rumeenia jõutõmme', 'compound', 2.5],
        ['Jalapress', 'compound', 5],
        ['Bulgaaria kükk hantlitega', 'compound', 2],
        ['Säärelihased jalapressil', 'isolation', 5],
      ] },
      { id: 'upper', name: 'Ülakeha', exercises: [
        ['Õlgadelt surumine hantlitega', 'compound', 2],
        ['Ploki allatõmme kitsa haardega', 'compound', 2.5],
        ['Kaldpingil surumine kangiga', 'compound', 2.5],
        ['Külgtõsted hantlitega', 'isolation', 1],
        ['Biitseps plokil', 'isolation', 2.5],
        ['Triitseps pea kohal plokil', 'isolation', 2.5],
      ] },
    ],
  },
  {
    id: 'ppl', name: 'Kolm päeva', note: 'Surumine, tõmbamine ja jalad. Jõusaal.',
    days: [
      { id: 'ppl-push', name: 'Surumine', exercises: [
        ['Lamades surumine kangiga', 'compound', 2.5],
        ['Õlgadelt surumine hantlitega', 'compound', 2],
        ['Külgtõsted hantlitega', 'isolation', 1],
        ['Triitseps plokil', 'isolation', 2.5],
      ] },
      { id: 'ppl-pull', name: 'Tõmme', exercises: [
        ['Ploki allatõmme', 'compound', 2.5],
        ['Sõudmine istudes', 'compound', 2.5],
        ['Tõmme näole plokil', 'isolation', 2.5],
        ['Biitseps hantlitega', 'isolation', 1],
      ] },
      { id: 'ppl-legs', name: 'Jalad', exercises: [
        ['Kükk kangiga', 'compound', 2.5],
        ['Rumeenia jõutõmme', 'compound', 2.5],
        ['Jalapress', 'compound', 5],
        ['Säärelihased jalapressil', 'isolation', 5],
      ] },
    ],
  },
  {
    id: 'full', name: 'Kogu keha', note: 'Kaks erinevat päeva vaheldumisi. Sobib alustajale.',
    days: [
      { id: 'full-a', name: 'Päev A', exercises: [
        ['Kükk kangiga', 'compound', 2.5],
        ['Lamades surumine kangiga', 'compound', 2.5],
        ['Sõudmine istudes', 'compound', 2.5],
        ['Külgtõsted hantlitega', 'isolation', 1],
      ] },
      { id: 'full-b', name: 'Päev B', exercises: [
        ['Rumeenia jõutõmme', 'compound', 2.5],
        ['Õlgadelt surumine hantlitega', 'compound', 2],
        ['Ploki allatõmme', 'compound', 2.5],
        ['Biitseps hantlitega', 'isolation', 1],
      ] },
    ],
  },
  {
    id: 'home', name: 'Kodus', note: 'Kaks päeva ilma varustuseta.',
    days: [
      { id: 'home-a', name: 'Päev A', exercises: [
        ['Kätekõverdused', 'isolation', 0],
        ['Kükk', 'isolation', 0],
        ['Kitsa haardega kätekõverdused', 'isolation', 0],
        ['Kõhulihased', 'isolation', 0],
      ] },
      { id: 'home-b', name: 'Päev B', exercises: [
        ['Väljaasted', 'isolation', 0],
        ['Tuharasild', 'isolation', 0],
        ['Jalad kõrgemal kätekõverdused', 'isolation', 0],
        ['Seljatõsted kõhuli', 'isolation', 0],
      ] },
    ],
  },
]

export function programRows(program: Program): { days: TrainingDay[]; exercises: Exercise[] } {
  return {
    days: program.days.map(({ id, name }, order) => ({ id, name, order, archived: false })),
    exercises: program.days.flatMap((day) =>
      day.exercises.map(([name, kind, incrementKg], order) => ({
        id: `${day.id}-${order}`,
        day: day.id,
        order,
        name,
        sets: 2,
        repMin: kind === 'compound' ? 6 : 10,
        repMax: kind === 'compound' ? 10 : 15,
        restSec: 120,
        incrementKg,
        archived: false,
      })),
    ),
  }
}

/** The days that every install had before days became editable. */
export const defaultDays = (): TrainingDay[] => programRows(PROGRAMS[0]!).days
