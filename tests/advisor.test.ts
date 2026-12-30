import 'fake-indexeddb/auto'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { loadQuestion } from '../src/lib/advisor'
import { AppDb } from '../src/lib/db/db'
import { updateSettings } from '../src/lib/db/settings'
import { createPlan, savePrice } from '../src/lib/food'

let db: AppDb
beforeEach(() => void (db = new AppDb('advisor-test')))
afterEach(() => db.delete())

it('works before anything is entered and marks prices as approximate', async () => {
  const text = await loadQuestion(db, '2027-01-04')
  expect(text).toMatch(/- Riis,? 1000 g: \d,\d\d\u00a0€ \(ligikaudne\)/)
  expect(text).toContain('Menüü:\n- pole koostatud')
  expect(text).not.toMatch(/€ \(\d/)
})

it('contains the menu, pantry, list, own prices and stale stock', async () => {
  for (const p of await db.packages.toArray()) await savePrice(db, p.id, 199, '2027-01-04')
  await updateSettings(db, { budgetCents: 3000 })
  await createPlan(db, '2027-01-04')
  await db.pantry.put({ ingredientId: 'juust', amount: 80, updated: '2026-12-20' })
  await updateSettings(db, { name: 'Salajane', heightCm: 180, goal: 'gain', avoid: 'pähklid' })
  await db.weights.put({ date: '2027-01-02', kg: 72.5 })
  const text = await loadQuestion(db, '2027-01-04')
  expect(text).toContain('Pikkus: 180 cm\nKaal: 72,5 kg\nEesmärk: kaalus juurde võtta\nAllergiad ja mida ma ei söö: pähklid')
  expect(text).not.toContain('Salajane')
  expect(text).toContain('Eelarve: 30,00\u00a0€')
  expect(text).toMatch(/- esmaspäev: /)
  expect(text).toContain('- Juust 80 g (vajab värskuse kontrolli)')
  expect(text).toContain('- Riis 1000 g: 1,99\u00a0€ (2027-01-04)')
  expect(text).toMatch(/Ostunimekirjas on:\n- .+ × /)
})
