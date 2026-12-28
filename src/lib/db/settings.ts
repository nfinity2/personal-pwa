import type { AppDb } from './db'
import { DEFAULT_SETTINGS, type Settings } from './schema'

export async function getSettings(db: AppDb): Promise<Settings> {
  return { ...DEFAULT_SETTINGS, ...(await db.settings.get('app')) }
}

export function updateSettings(db: AppDb, patch: Partial<Omit<Settings, 'id'>>): Promise<void> {
  return db.transaction('rw', db.settings, async () => {
    await db.settings.put({ ...(await getSettings(db)), ...patch })
  })
}
