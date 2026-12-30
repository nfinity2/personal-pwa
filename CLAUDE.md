# Päevik

Personal offline PWA for one user on an iPhone. Plan: `docs/PLAN.md`.

## Hard rules
- No attribution in commits, PRs or files: no Co-Authored-By, no "Generated
  with", no session links. Commit as the repo owner.
- Push finished work to `main` without asking, once `npm run verify` passes; this
  also deploys it. Ask before changing repository settings or rewriting history.
- No backend, accounts, analytics or scraping. No network requests at runtime
  beyond the app's own files. The weekly advisor only builds a question that the
  user shares with an AI app of their choice; never add API keys.
- Never invent grocery prices. Seeded prices stay empty. `typicalPrices.ts` holds prices
  that were really listed; the user asked for them. They are always shown as approximate
  and never written to `packages`. Do not collect prices from sites that forbid it.
- No personal data or secrets in the repo.
- UI text in Estonian. Code, comments and docs in English.
- After each phase: `npm run verify`, commit, push, then give phone test steps.

## Commands
- `npm run dev` dev server; `npm run verify` type check + tests + build
- `npm run icons` regenerate PNG icons from `scripts/icon.svg` (needs Playwright)

## Architecture
- Vite, Svelte 5 (runes), TypeScript, Dexie, vite-plugin-pwa, Vitest.
- `src/lib/` holds logic without UI; `src/screens/` one file per screen;
  `src/components/` shared UI. Domain logic is pure and unit tested.
- Hash routing (`#/trenn`), base path `/personal-pwa/`.

## Data
- `src/lib/db/schema.ts` lists every table with the version that introduced it.
  A new table or index needs a new `db.version(n)`; never edit a shipped one.
- Every table must be in `TABLES`, with a row validator, or it is not backed up.
- If a shipped row shape changes, add both a Dexie upgrade and an entry in
  `BACKUP_MIGRATIONS`, so old backups still import.
- Money is integer cents. Amounts are integer g, ml or pcs. Dates are local
  `YYYY-MM-DD`; timestamps are ISO strings.

## Training
- No ready-made exercises or days: the user asked for them to go. The screen opens
  on a form, and exercises come from what the user types. Names match regardless
  of case. `trainingDays` are workouts the user named, as lists of exercise ids.
  `oldExercises.ts` only cleans up what versions 2 and 3 seeded.
- What was started today without saved sets is in localStorage (`started.ts`), not
  in backups: iOS may close the app between sets.
- `progress.ts` holds the chart data, the next workout (the named one that has
  waited longest) and the rule for the backup reminder.
- `isRecord` and the "Jõud" chart share one estimate (Epley, up to 12 reps).
- `History.svelte` edits past days with `ExerciseBlock` and `past` (no rest timer).
- A shared workout (`shareWorkout.ts`) is plain text with names and sets, never results.
- To-dos were removed from the UI; the `todos` table stays for old backups.

## Eating
- Daily kcal tracking was built and removed: the user did not want it. The tables
  `dayLogs` and `eaten` and the setting `kcalTarget` stay for old backups.
- `eatRecipe` takes a recipe from the pantry and returns its undo.
- `reservedAmounts` is food promised to open dinners; other recipes may not use it.

## Food flow
- `createPlan` writes the plan and its shopping list; `finishShopping` moves
  ticked goods to the pantry; `setCooked` takes a dinner out of it (and undoes).
- The planner (`src/lib/planner/`) is pure and never reads the database.
- `goods.ts` reads free text: pantry notes (unknown goods become ingredients
  without packages) and receipts. The app has no image recognition; the user's AI
  app turns the photo into text, and prices are saved only after confirmation.
- `saveReceipt` stores prices, stocks the pantry, takes the goods off the list and
  records one purchase, so "Ostud tehtud" must not follow for the same goods. Stock
  that was updated today or yesterday is left for the user to confirm, against double counting.
- `withTypicalPrices` fills missing prices when calculating. A price without a
  `priceDate` is approximate, on the shopping list too; an own price replaces it.
- `importRecipe.ts` brings in a recipe the same way: it builds the question and reads
  the pasted answer, never a web page. Imported recipes stay `estimated`; new
  ingredients get unpriced packages with guessed sizes in both stores.
- `swapDinner` changes one dinner and renews the list with the planner's `fixed`
  dinners. Leaving goods from the list always goes through `bank`, which records
  what they cost in `purchases`.
- Own shopping items marked as food carry an `ingredientId`, so they are stocked.
- `avoidIngredients` keeps recipes out of the menu; `avoid` is free text for the advisor.
- Every recipe has a `meal`; only dinners are planned. Calorie groups (`meals.ts`)
  are worked out from kcal, never stored.
- New seed recipes for existing users: `ADDED` in `db/meals.ts` by schema version.
  Their kcal and protein are calculated from the ingredients, never guessed.
- Coffee milk is the ingredient `piim`, settled when a later week is planned.

## Timetable
- The app only opens the user's timetable link (Settings). Do not fetch Tahvel:
  it sends no CORS headers and its robots.txt bars automation. Importing .ics
  files by hand was built and dropped: too much work for the user.

## UI
- Dark only. Tokens in `src/app.css`; one accent, reflector yellow by default.
  The user may pick the accent, a dark background and a photo; `theme.ts` corrects
  colours that would make text unreadable. Never hard-code a colour; only the food
  in `dish.ts` and its plate have their own.
- Big numbers and headings use `--display` (Barlow Condensed, bundled). The weight
  plate (`Plate.svelte`) is the signature; `DishArt` draws recipes from ingredients.
- Sections sit on `--surface` cards; fields on a card use `--bg`.
- No gradients, glows or emoji. Touch targets at least 48 px, inputs at least
  16 px (iOS zooms otherwise). Main actions within thumb reach.
- Accept both comma and dot as the decimal separator (`parseDecimal`).
