export type PersistState = 'persisted' | 'not-persisted' | 'unsupported'

/** Asks the browser not to evict our data; safe to call on every start. */
export async function requestPersistence(): Promise<PersistState> {
  try {
    if (!navigator.storage?.persist) return 'unsupported'
    const ok = (await navigator.storage.persisted()) || (await navigator.storage.persist())
    return ok ? 'persisted' : 'not-persisted'
  } catch {
    return 'unsupported'
  }
}
