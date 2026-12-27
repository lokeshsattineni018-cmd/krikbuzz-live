import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import { randomBytes, createHash, scrypt, timingSafeEqual } from 'node:crypto'
import { promisify } from 'node:util'
import { generateVAPIDKeys } from 'web-push'
const derive = promisify(scrypt)
const digest = (raw) => createHash('sha256').update(raw).digest('hex')
export function fail(status, message) {
  throw Object.assign(new Error(message), { status })
}
export function store(path, existingKeys) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true })
  const db = new DatabaseSync(path)
  db.exec(`
 PRAGMA busy_timeout=4000;
 PRAGMA journal_mode=WAL;
 PRAGMA synchronous=NORMAL;
 PRAGMA foreign_keys=ON;
 CREATE TABLE IF NOT EXISTS users(
 id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, name TEXT NOT NULL, salt TEXT, password TEXT,
 role TEXT NOT NULL DEFAULT 'fan' CHECK(role IN ('admin','fan')), bot INTEGER NOT NULL DEFAULT 0);
 CREATE TABLE IF NOT EXISTS sessions(hash TEXT PRIMARY KEY,user INTEGER NOT NULL REFERENCES users(id),expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS balls(
 seq INTEGER PRIMARY KEY,cycle INTEGER NOT NULL,innings INTEGER NOT NULL,over_no INTEGER NOT NULL,record TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS innings_history ON balls(cycle,innings,over_no);
 CREATE TABLE IF NOT EXISTS clock(id INTEGER PRIMARY KEY,due INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS picks(cycle INTEGER, innings INTEGER, over_no INTEGER, user INTEGER REFERENCES users(id),
 bucket TEXT NOT NULL CHECK(bucket IN ('0-5','6-10','11+')), runs INTEGER, points INTEGER,
 PRIMARY KEY(cycle,innings,over_no,user));
 CREATE TABLE IF NOT EXISTS chat(id INTEGER PRIMARY KEY,cycle INTEGER, user INTEGER REFERENCES users(id),text TEXT,ts INTEGER,seq INTEGER);
 CREATE INDEX IF NOT EXISTS chat_time ON chat(cycle,id);
 CREATE TABLE IF NOT EXISTS votes(cycle INTEGER,user INTEGER REFERENCES users(id),team INTEGER,PRIMARY KEY(cycle,user));
 CREATE TABLE IF NOT EXISTS likes(message INTEGER REFERENCES chat(id), user INTEGER REFERENCES users(id),PRIMARY KEY(message,user));
 CREATE TABLE IF NOT EXISTS limits(id INTEGER PRIMARY KEY,category TEXT,actor TEXT,ts INTEGER);
 CREATE INDEX IF NOT EXISTS time_window ON limits(category,actor,ts);
 CREATE TABLE IF NOT EXISTS summaries(cycle INTEGER,innings INTEGER,detail TEXT,PRIMARY KEY(cycle,innings));
 CREATE TABLE IF NOT EXISTS qwen_lines(id TEXT PRIMARY KEY,line TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS gemini_cache(id TEXT PRIMARY KEY,result TEXT NOT NULL,expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS gemini_requests(ts INTEGER NOT NULL,units INTEGER NOT NULL,kind TEXT NOT NULL);
 CREATE INDEX IF NOT EXISTS gemini_window ON gemini_requests(ts);
 CREATE TABLE IF NOT EXISTS gemini_leases(id TEXT PRIMARY KEY,owner TEXT NOT NULL,expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS gemini_pause(id INTEGER PRIMARY KEY,until_ms INTEGER NOT NULL,reason TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS ai_events(id INTEGER PRIMARY KEY,ts INTEGER NOT NULL,feature TEXT NOT NULL,seq INTEGER,cache TEXT NOT NULL,model TEXT NOT NULL,elapsed_ms INTEGER NOT NULL,outcome TEXT NOT NULL,used INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS settings(k TEXT PRIMARY KEY,v TEXT);
 CREATE TABLE IF NOT EXISTS subscriptions(endpoint TEXT PRIMARY KEY, user INTEGER REFERENCES users(id),sub TEXT);
 `)
  const queries = new Map()
  const query = (sql) => {
    if (!queries.has(sql)) queries.set(sql, db.prepare(sql))
    return queries.get(sql)
  }
  const get = (sql, ...p) => query(sql).get(...p),
    all = (sql, ...p) => query(sql).all(...p),
    run = (sql, ...p) => query(sql).run(...p)
  function transaction(fn) {
    db.exec('BEGIN IMMEDIATE')
    try {
      const v = fn()
      db.exec('COMMIT')
      return v
    } catch (e) {
      db.exec('ROLLBACK')
      throw e
    }
  }
  const keys = transaction(() => {
    const row = get("SELECT v FROM settings WHERE k='vapid'")
    if (row) return JSON.parse(row.v)
    const pair = existingKeys ?? generateVAPIDKeys()
    run("INSERT INTO settings VALUES('vapid',?)", JSON.stringify(pair))
    return pair
  })
  function limit(cat, actor, quota, ms) {
    transaction(() => {
      const now = Date.now()
      run('DELETE FROM limits WHERE category=? AND actor=? AND ts<=?', cat, actor, now - ms)
      if (get('SELECT count(*) n FROM limits WHERE category=? AND actor=?', cat, actor).n >= quota)
        fail(429, 'Too many requests. Try again shortly.')
      run('INSERT INTO limits(category,actor,ts) VALUES (?,?,?)', cat, actor, now)
    })
  }
  async function auth(body, signup) {
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
    const password = body.password,
      name = typeof body.name === 'string' ? body.name.trim() : ''
    if (
      email.length > 254 ||
      !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) ||
      email.includes('@demo.invalid') ||
      typeof password !== 'string' ||
      password.length > 256 ||
      !password.length
    )
      fail(400, 'Enter a valid email and password.')
    if (signup && (!name || name.length > 40 || password.length < 8))
      fail(400, 'Use a name up to 40 characters and at least 8 characters for the password.')
    let user = get('SELECT * FROM users WHERE email=? AND bot=0', email)
    const salt = user?.salt || randomBytes(16).toString('hex')
    const key = await derive(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 })
    if (signup) {
      if (
        !run(
          'INSERT OR IGNORE INTO users(email,name,salt,password) VALUES (?,?,?,?)',
          email,
          name,
          salt,
          key.toString('hex'),
        ).changes
      )
        fail(409, 'Email already registered.')
      user = get('SELECT * FROM users WHERE email=?', email)
    } else if (!user || !timingSafeEqual(key, Buffer.from(user.password, 'hex')))
      fail(401, 'Invalid email or password.')
    const token = randomBytes(32).toString('base64url')
    run('DELETE FROM sessions WHERE expires<=?', Date.now())
    run('INSERT INTO sessions VALUES (?,?,?)', digest(token), user.id, Date.now() + 604800000)
    return { token, user: { id: user.id, email, name: user.name, role: user.role } }
  }
  const session = (t) =>
    t
      ? get(
          'SELECT id,name,email,role FROM users JOIN sessions ON sessions.user=users.id WHERE hash=? AND expires>?',
          digest(t),
          Date.now(),
        )
      : null
  const logout = (t) => run('DELETE FROM sessions WHERE hash=?', digest(t))
  return { run, all, get, transaction, limit, auth, session, logout, keys, close: () => db.close() }
}
