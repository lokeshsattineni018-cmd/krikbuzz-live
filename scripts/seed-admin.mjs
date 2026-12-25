import { store } from '../server/store.mjs'

// Never promote an account previously registered through the public API.
export async function seedAdmin(
  db,
  { ADMIN_EMAIL: email, ADMIN_PASSWORD: password, ADMIN_NAME: name = 'Match admin' },
) {
  if (!email?.trim() || !password || password.length < 12)
    throw Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (at least 12 characters).')
  const existing = db.get('SELECT role FROM users WHERE email=?', email.trim().toLowerCase())
  if (existing?.role === 'admin') return 'Admin already exists. Credentials unchanged.'
  if (existing) throw Error('Email belongs to a fan. Use a new email.')
  const { user, token } = await db.auth({ email, password, name }, true)
  db.transaction(() => {
    db.logout(token)
    db.run("UPDATE users SET role='admin' WHERE id=?", user.id)
  })
  return 'Admin created.'
}
if (import.meta.main) {
  const db = store(process.env.DB_PATH || 'data/krikbuzz.sqlite')
  try {
    console.log(await seedAdmin(db, process.env))
  } finally {
    db.close()
  }
}
