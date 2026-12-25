import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, statSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { snapshotDatabase } from '../scripts/backup.mjs'
import { store } from '../server/store.mjs'
import { createAI } from '../server/ai.mjs'
import { createEngine } from '../server/engine.mjs'

test('An online snapshot restores the match, session, push key and pending pick without overwriting', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'kb-restore-'))
  const source = join(dir, 'live.sqlite'),
    copy = join(dir, 'backups', 'test.sqlite')
  const db = store(source),
    ai = createAI('off')
  const engine = createEngine(db, ai, () => {}, { interval: 60000 })
  t.after(() => {
    engine.close()
    ai.close()
    db.close()
    rmSync(dir, { recursive: true, force: true })
  })
  const { user, token } = await db.auth(
    { name: 'Backup test', email: 'snapshot@example.org', password: 'new-test-user' },
    true,
  )
  engine.selectPick(user.id, { innings: 2, over: 19, bucket: '6-10' })
  const seq = engine.tick(true).seq
  assert.equal(await snapshotDatabase(source, copy), seq)
  engine.tick(true)
  await assert.rejects(snapshotDatabase(source, copy), { code: 'EEXIST' })
  if (process.platform !== 'win32') assert.equal(statSync(copy).mode & 0o077, 0)
  const restored = store(copy)
  const replica = createEngine(restored, ai, () => {}, { interval: 60000 })
  try {
    assert.equal(replica.head().seq, seq)
    assert.equal(restored.keys.publicKey, db.keys.publicKey)
    assert.equal(restored.session(token).id, user.id)
    assert.equal(replica.picks(user.id)[0].bucket, '6-10')
    assert.equal(replica.tick(true).seq, seq + 1)
  } finally {
    replica.close()
    restored.close()
  }
})
