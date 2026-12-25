// Local, one-shot operator commands. Never expose an admin bootstrap endpoint.
import { connect } from '../cloud/postgres.mjs'
import { project } from '../cloud/match.mjs'
import { seedAdmin } from './seed-admin.mjs'

export async function provision(repo, command, env, fetchImpl) {
  if (!['admin', 'commentary'].includes(command)) throw Error('Choose admin or commentary')
  if (command === 'commentary' && !env.GEMINI_API_KEY) throw Error('Missing Gemini configuration')
  return repo.write(async (state, now) => {
    const room = project(state, now, command === 'commentary' ? { env, fetchImpl } : null)
    try {
      let result
      if (command === 'admin') {
        result = await seedAdmin(room.db, env)
      } else {
        // One constrained batch covers all outcomes. The fallback stays live
        // while the batch is pending. Persist cooldown even on a provider error.
        const start = performance.now()
        await room.ai.commentary(state.balls[0])
        const lines = state.balls.map((d) => room.ai.cachedCommentary(d))
        const ms = +(performance.now() - start).toFixed(3)
        if (lines.every((line) => line?.provider === 'gemini')) {
          state.balls.forEach((d, i) =>
            Object.assign(d, {
              commentary: lines[i].text,
              source: 'model',
              provider: 'gemini',
              commentaryPath: 'precomputed',
              commentaryMs: null,
            }),
          )
          result = 'Verified ' + lines.length + ' lines in ' + ms + ' ms for the batch.'
        } else result = 'No verified batch. Existing commentary retained.'
      }
      room.save()
      return result
    } finally {
      room.close()
    }
  })
}
if (import.meta.main) {
  let repo
  try {
    repo = await connect()
    const result = await provision(repo, process.argv[2], process.env)
    console.log(result)
    if (result.startsWith('No verified')) process.exitCode = 1
  } catch (e) {
    console.error('Setup failed. Check the database URL, operator inputs and role.', e.code || e.status || '')
    process.exitCode = 1
  } finally {
    await repo?.close()
  }
}
