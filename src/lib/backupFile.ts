import { localDate } from './dates'
import { createBackup } from './db/backup'
import type { AppDb } from './db/db'
import { updateSettings } from './db/settings'
import { saveTextFile } from './files'

/** Hands the user a backup file; false when they cancelled. */
export async function exportBackup(db: AppDb): Promise<boolean> {
  const now = new Date()
  const json = JSON.stringify(await createBackup(db, now), null, 2)
  if (!(await saveTextFile(`paevik-${localDate(now)}.json`, json))) return false
  await updateSettings(db, { lastBackupAt: now.toISOString() })
  return true
}
