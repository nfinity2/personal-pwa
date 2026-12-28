# Plan

## Starting facts
- Kitchen (Haapsalu, Mon-Thu): hob with pan and pots, microwave. No oven, no
  freezer: recipes must fit that, and leftovers are used within the week.
- Pantry at start: salt, pepper, spices (always available, never priced) and
  cooking oil (editable amount).
- Gym: cables, dumbbells, bench, squat rack, leg press, lat pulldown, row.
- Sets: 2 to failure, 2 min rest. Failure needs a target range before "add
  weight" can work, so defaults are 6-10 reps for compound lifts and 10-15 for
  isolation. Both are editable per exercise.

## Phases
1. **Shell**: tabs, settings, Dexie, JSON export/import, persistent storage,
   installable offline shell.
2. **Trenn**: own exercises and named workouts (ready-made ones were dropped), prefilled one-tap sets, rest timer,
   progression hint, badminton log.
3. **Planner**: pure TypeScript in `src/lib/planner/`, unit tests first.
4. **Toit and Pood**: recipes, fast price entry, pantry, dinner plan, shopping.
5. **Täna, offline, deploy**: to-do, kcal, today's dinner and workout, offline
   audit on a real iPhone, GitHub Pages.

Each phase ends with type check, tests, build, phone test steps, commit, and a
wait for the owner's OK.

## Planner approach
- Enumerate every multiset of recipes of the requested size. 12 recipes and 4
  dinners give 1365 candidates, so exhaustive search is instant.
- Pool ingredient demand over the whole plan, subtract the pantry, then find the
  cheapest whole-package mix per ingredient in the chosen store.
- Rank by total price, with deterministic tie-breaks. Budget never filters the
  search: it only decides whether a shortfall is reported.
- Money is integer cents; amounts are integer g, ml or pcs.

## Risks
- iOS can evict web storage: request persistence, and show the last backup date.
- iOS keeps Safari and Home Screen data apart: install first, then enter data.
- iOS suspends timers in the background: the rest timer stores its end time.
