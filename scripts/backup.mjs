import { DatabaseSync, backup } from 'node:sqlite'
import { closeSync, existsSync, mkdirSync, openSync, rmSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { randomUUID } from 'node:crypto'

// SQLite's online backup API includes committed WAL transactions. Never copy a
// live .sqlite file by itself. The backup contains the same private data as the DB.
export async function snapshotDatabase(source, destination) {
  const db = new DatabaseSync(source, { readOnly: true })
  try {
    mkdirSync(dirname(destination), { recursive: true, mode: 0o700 })
    closeSync(openSync(destination, 'wx', 0o600))
    try {
      await backup(db, destination)
      const copy = new DatabaseSync(destination, { readOnly: true })
      try {
        if (copy.prepare('PRAGMA quick_check').get().quick_check !== 'ok')
          throw Error('Snapshot integrity check failed.')
        const { seq } = copy.prepare('SELECT max(seq) seq FROM balls').get()
        if (!Number.isSafeInteger(seq)) throw Error('No match recorded yet.')
        return seq
      } finally {
        copy.close()
      }
    } catch (error) {
      rmSync(destination, { force: true })
      throw error
    }
  } finally {
    db.close()
  }
}

if (import.meta.main) {
  if (existsSync('.env')) process.loadEnvFile('.env')
  const source = resolve(process.env.DB_PATH || 'data/krikbuzz.sqlite')
  const destination = join(dirname(source), 'backups', 'match-' + Date.now() + '-' + randomUUID() + '.sqlite')
  const seq = await snapshotDatabase(source, destination)
  console.log('Verified private snapshot through sequence ' + seq + ' at ' + destination)
}
