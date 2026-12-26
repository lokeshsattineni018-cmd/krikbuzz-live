// Inspect the same persistent reservations as the server, without using a Gemini request.
import { existsSync } from 'node:fs'
import { createGemini } from '../server/gemini.mjs'
import { store } from '../server/store.mjs'
if (existsSync('.env')) process.loadEnvFile('.env')
const mode = process.env.AI_MODE ?? (process.env.NODE_ENV === 'production' ? 'off' : 'auto')
const file = process.env.DB_PATH || 'data/krikbuzz.sqlite'
const db = store(existsSync(file) ? file : ':memory:')
try {
  const cloud = ['auto', 'gemini'].includes(mode) && createGemini(db)
  if (!cloud) {
    console.log(
      'Cloud disabled. ' +
        (mode === 'off'
          ? 'AI_MODE=off.'
          : 'Using Qwen. For Gemini, set AI_MODE=auto, GEMINI_API_KEY and positive budgets in the root .env.'),
    )
  } else {
    const { model, limits, attempts, entries, pausedUntil, reason } = cloud.status()
    console.log(
      'Gemini configured (' +
        model +
        '). ' +
        (mode === 'gemini' ? 'Qwen is off.' : 'Qwen is the backup and moderates chat.'),
    )
    console.log('Gemini requests in the last minute: ' + attempts.recent + '/' + limits.rpm)
    console.log('Estimated input units in the last minute: ' + attempts.tokens + '/' + limits.tpm)
    console.log('Gemini requests in the last 24 hours: ' + attempts.today + '/' + limits.rpd)
    console.log('Valid cached Gemini responses: ' + entries)
    if (pausedUntil) console.log('Paused until ' + new Date(pausedUntil).toISOString() + ' (' + reason + ').')
    if (!entries)
      console.log(
        'No validated Gemini responses cached yet. Start the app with npm run dev to populate the cache.',
      )
    console.log('Local diagnostics only. This command does not call Gemini or validate the current key.')
    cloud.close()
  }
} finally {
  db.close()
}
