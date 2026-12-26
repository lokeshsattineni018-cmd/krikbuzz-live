import { initial } from './match.mjs'

// A single demo room. Serialize writers across function instances. Snapshot
// reads use MVCC, so credential hashing never holds up the live clock.
export function repository(pool) {
  let ready
  async function init() {
    // Serialize first-time DDL across concurrent cold starts on a pooled URL.
    const client = await pool.connect()
    try {
      await client.query('BEGIN')
      await client.query('SELECT pg_advisory_xact_lock(723152673)')
      await client.query(`CREATE TABLE IF NOT EXISTS kb_demo_v1 (
      id smallint PRIMARY KEY CHECK(id=1), revision integer NOT NULL DEFAULT 1,
      state jsonb NOT NULL, pushed bigint NOT NULL DEFAULT 0)`)
      if (!(await client.query('SELECT 1 FROM kb_demo_v1 WHERE id=1')).rowCount) {
        const now = Number(
          (await client.query('SELECT floor(extract(epoch from clock_timestamp())*1000) AS ms')).rows[0].ms,
        )
        await client.query('INSERT INTO kb_demo_v1(id,state) VALUES (1,$1) ON CONFLICT DO NOTHING', [
          initial(now),
        ])
      }
      await client.query('COMMIT')
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {})
      throw error
    } finally {
      client.release()
    }
  }
  function ensure() {
    return (ready ??= init().catch((e) => {
      ready = null
      throw e
    }))
  }
  const time = 'floor(extract(epoch from clock_timestamp())*1000)::bigint AS ms'
  async function read(revision = 0) {
    await ensure()
    const {
      rows: [r],
    } = await pool.query(
      'SELECT revision, CASE WHEN revision<>$1 THEN state END AS state,' +
        time +
        ' FROM kb_demo_v1 WHERE id=1',
      [revision],
    )
    return { revision: r.revision, state: r.state, now: Number(r.ms) }
  }
  async function write(fn) {
    await ensure()
    const c = await pool.connect()
    try {
      await c.query('BEGIN')
      await c.query("SET LOCAL lock_timeout='12s'")
      const {
        rows: [{ state }],
      } = await c.query('SELECT state FROM kb_demo_v1 WHERE id=1 FOR UPDATE')
      const {
        rows: [{ ms }],
      } = await c.query('SELECT ' + time)
      const result = await fn(state, Number(ms))
      await c.query('UPDATE kb_demo_v1 SET state=$1, revision=revision+1 WHERE id=1', [state])
      await c.query('COMMIT')
      return result
    } catch (e) {
      await c.query('ROLLBACK').catch(() => {})
      throw e
    } finally {
      c.release()
    }
  }
  async function claim(seq) {
    return (
      (await pool.query('UPDATE kb_demo_v1 SET pushed=$1 WHERE id=1 AND pushed<$1', [seq])).rowCount === 1
    )
  }
  return { read, write, claim, close: () => pool.end() }
}

const WEAK_SSL_MODES = new Set(['prefer', 'require', 'verify-ca'])

/** Normalizes pg v8 SSL aliases to explicit verify-full semantics so pg does not emit SECURITY WARNING. */
export function normalizePostgresUrl(url) {
  if (!url || typeof url !== 'string') return url
  let parsed
  try {
    parsed = new URL(url)
  } catch {
    return url
  }
  if (parsed.searchParams.get('uselibpqcompat')?.toLowerCase() === 'true') return url
  const mode = parsed.searchParams.get('sslmode')?.toLowerCase()
  if (!mode || !WEAK_SSL_MODES.has(mode)) return url
  parsed.searchParams.set('sslmode', 'verify-full')
  return parsed.toString()
}

export async function connect(url = process.env.DATABASE_URL) {
  if (!url) throw Error('DATABASE_URL required')
  const { Pool } = await import('pg')
  const pool = new Pool({
    connectionString: normalizePostgresUrl(url),
    max: 4,
    idleTimeoutMillis: 5000,
    connectionTimeoutMillis: 10000,
    allowExitOnIdle: true,
  })
  pool.on('error', () => console.error('Idle database connection lost'))
  return repository(pool)
}
