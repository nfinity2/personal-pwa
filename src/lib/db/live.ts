import { liveQuery } from 'dexie'
import { readable, type Readable } from 'svelte/store'

/** Svelte store that re-runs a Dexie query on change; undefined while loading. */
export function live<T>(query: () => Promise<T>): Readable<T | undefined> {
  return readable<T | undefined>(undefined, (set) => {
    const sub = liveQuery(query).subscribe({
      next: set,
      error: (err) => console.error('Live query failed', err),
    })
    return () => sub.unsubscribe()
  })
}
