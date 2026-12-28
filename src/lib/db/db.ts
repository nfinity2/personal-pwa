import Dexie, { type EntityTable } from 'dexie'
import { SCHEMA_VERSION, type Settings } from './schema'

export class AppDb extends Dexie {
  settings!: EntityTable<Settings, 'id'>

  constructor(name = 'paevik') {
    super(name)
    // Never edit a shipped version: add the next one below it.
    this.version(1).stores({ settings: 'id' })
    if (this.verno !== SCHEMA_VERSION) throw new Error('SCHEMA_VERSION is out of date')
  }
}

export const db = new AppDb()
