// Local, one-shot operator commands. Never expose an admin bootstrap endpoint.
import { chmodSync, mkdirSync, realpathSync, statSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join, resolve, sep } from 'node:path'
import { connect } from '../cloud/postgres.mjs'
import { project } from '../cloud/match.mjs'
import { phrases } from '../server/ai.mjs'
import { seedAdmin } from './seed-admin.mjs'

const QA_FAN_EMAIL = /^qa-fan-/i
const REPO_ROOT = realpathSync(resolve(import.meta.dirname, '..'))

function assertOutsideRepo(targetPath) {
  if (!targetPath || typeof targetPath !== 'string') throw Error('Backup path required')
  const abs = resolve(targetPath)
  if (abs === REPO_ROOT || abs.startsWith(REPO_ROOT + sep)) {
    throw Error('Backup path must be outside the repository')
  }
  let cursor = dirname(abs)
  while (cursor && cursor !== dirname(cursor)) {
    try {
      const real = realpathSync(cursor)
      if (real === REPO_ROOT || real.startsWith(REPO_ROOT + sep)) {
        throw Error('Backup path must be outside the repository')
      }
      break
    } catch (e) {
      if (e?.code !== 'ENOENT') throw e
      cursor = dirname(cursor)
    }
  }
  return abs
}

function writeOwnerBackup(backupPath, state) {
  const abs = assertOutsideRepo(backupPath)
  mkdirSync(dirname(abs), { recursive: true, mode: 0o700 })
  const payload = JSON.stringify(state) + '\n'
  writeFileSync(abs, payload, { mode: 0o600 })
  chmodSync(abs, 0o600)
  const mode = (statSync(abs).mode & 0o777).toString(8).padStart(4, '0')
  return { path: abs, mode, bytes: Buffer.byteLength(payload) }
}

function placeholders(ids) {
  return ids.map(() => '?').join(',')
}

function inspectPlan(db, state, extraIds = []) {
  const extraIdSet = new Set(extraIds)
  const allUsers = db.all('SELECT id, email, name, role, bot FROM users ORDER BY id')
  for (const u of allUsers) {
    if (extraIdSet.has(u.id) && (u.role !== 'fan' || u.bot !== 0)) {
      throw Error('Refusing explicit id for non-fan account: ' + u.id)
    }
  }
  const removeUsers = allUsers.filter(
    (u) => u.role === 'fan' && u.bot === 0 && (QA_FAN_EMAIL.test(u.email) || extraIdSet.has(u.id)),
  )
  const removeIds = removeUsers.map((u) => u.id)
  const removeIdSet = new Set(removeIds)
  const keepUsers = allUsers.filter((u) => !removeIdSet.has(u.id))

  let picks = [],
    chat = [],
    likesCount = 0,
    votesCount = 0,
    sessionsCount = 0,
    subscriptionsCount = 0,
    limitsCount = 0
  if (removeIds.length) {
    const inUsers = placeholders(removeIds)
    picks = db.all(
      `SELECT cycle, innings, over_no, user, bucket, runs, points FROM picks WHERE user IN (${inUsers}) ORDER BY cycle, innings, over_no, user`,
      ...removeIds,
    )
    chat = db.all(
      `SELECT id, cycle, user, text, ts, seq FROM chat WHERE user IN (${inUsers}) ORDER BY id`,
      ...removeIds,
    )
    const chatIds = chat.map((c) => c.id)
    likesCount = chatIds.length
      ? db.get(
          `SELECT COUNT(*) AS n FROM likes WHERE user IN (${inUsers}) OR message IN (${placeholders(chatIds)})`,
          ...removeIds,
          ...chatIds,
        ).n
      : db.get(`SELECT COUNT(*) AS n FROM likes WHERE user IN (${inUsers})`, ...removeIds).n
    votesCount = db.get(`SELECT COUNT(*) AS n FROM votes WHERE user IN (${inUsers})`, ...removeIds).n
    sessionsCount = db.get(`SELECT COUNT(*) AS n FROM sessions WHERE user IN (${inUsers})`, ...removeIds).n
    subscriptionsCount = db.get(`SELECT COUNT(*) AS n FROM subscriptions WHERE user IN (${inUsers})`, ...removeIds).n
    const actors = removeIds.map((id) => 'user:' + id)
    limitsCount = db.get(`SELECT COUNT(*) AS n FROM limits WHERE actor IN (${placeholders(actors)})`, ...actors).n
  }

  const keepPickCounts = db.all(
    `SELECT user, COUNT(*) AS picks FROM picks ${removeIds.length ? `WHERE user NOT IN (${placeholders(removeIds)})` : ''} GROUP BY user ORDER BY user`,
    ...removeIds,
  )
  const keepChatCounts = db.all(
    `SELECT user, COUNT(*) AS messages FROM chat ${removeIds.length ? `WHERE user NOT IN (${placeholders(removeIds)})` : ''} GROUP BY user ORDER BY user`,
    ...removeIds,
  )

  return {
    remove: {
      users: removeUsers,
      picks,
      chat,
      counts: {
        users: removeUsers.length,
        picks: picks.length,
        chat: chat.length,
        likes: likesCount,
        votes: votesCount,
        sessions: sessionsCount,
        subscriptions: subscriptionsCount,
        limits: limitsCount,
      },
    },
    keep: {
      users: keepUsers,
      picksByUser: keepPickCounts,
      chatByUser: keepChatCounts,
      picksTotal: db.get(
        `SELECT COUNT(*) AS n FROM picks ${removeIds.length ? `WHERE user NOT IN (${placeholders(removeIds)})` : ''}`,
        ...removeIds,
      ).n,
      chatTotal: db.get(
        `SELECT COUNT(*) AS n FROM chat ${removeIds.length ? `WHERE user NOT IN (${placeholders(removeIds)})` : ''}`,
        ...removeIds,
      ).n,
    },
    preserved: {
      ballsCount: Array.isArray(state.balls) ? state.balls.length : 0,
      geminiCommentaryCount: Array.isArray(state.balls)
        ? state.balls.filter((b) => b?.source === 'model' && b?.provider === 'gemini').length
        : 0,
      geminiCacheEntries: db.get('SELECT COUNT(*) AS n FROM gemini_cache').n,
      geminiRequestsCount: db.get('SELECT COUNT(*) AS n FROM gemini_requests').n,
      matchEndSeq: state.end,
      segmentsCount: Array.isArray(state.segments) ? state.segments.length : 0,
    },
  }
}

export async function cleanup(repo, { apply = false, backupPath, ids = [] } = {}) {
  const defaultBackup = join(
    homedir(),
    '.krikbuzz-backups',
    'krikbuzz-room-' + new Date().toISOString().replace(/[:.]/g, '-') + '.json',
  )
  const targetBackup = backupPath || defaultBackup
  assertOutsideRepo(targetBackup)

  if (!apply) {
    const { state, now } = await repo.read(0)
    const backup = writeOwnerBackup(targetBackup, state)
    const room = project(state, now)
    try {
      return { mode: 'dry-run', backup, ...inspectPlan(room.db, state, ids) }
    } finally {
      room.close()
    }
  }

  return repo.write(async (state, now) => {
    const backup = writeOwnerBackup(targetBackup, state)
    const room = project(state, now)
    try {
      const plan = inspectPlan(room.db, state, ids)
      const removeIds = plan.remove.users.map((u) => u.id)
      const before = plan.preserved
      if (removeIds.length) {
        const inUsers = placeholders(removeIds)
        const chatIds = plan.remove.chat.map((c) => c.id)
        const actors = removeIds.map((id) => 'user:' + id)
        room.db.transaction(() => {
          if (chatIds.length) {
            room.db.run(
              `DELETE FROM likes WHERE user IN (${inUsers}) OR message IN (${placeholders(chatIds)})`,
              ...removeIds,
              ...chatIds,
            )
          } else {
            room.db.run(`DELETE FROM likes WHERE user IN (${inUsers})`, ...removeIds)
          }
          room.db.run(`DELETE FROM chat WHERE user IN (${inUsers})`, ...removeIds)
          room.db.run(`DELETE FROM picks WHERE user IN (${inUsers})`, ...removeIds)
          room.db.run(`DELETE FROM votes WHERE user IN (${inUsers})`, ...removeIds)
          room.db.run(`DELETE FROM sessions WHERE user IN (${inUsers})`, ...removeIds)
          room.db.run(`DELETE FROM subscriptions WHERE user IN (${inUsers})`, ...removeIds)
          room.db.run(`DELETE FROM limits WHERE actor IN (${placeholders(actors)})`, ...actors)
          room.db.run(`DELETE FROM users WHERE id IN (${inUsers})`, ...removeIds)
        })
      }
      room.save()
      const after = inspectPlan(room.db, state)
      if (
        after.preserved.ballsCount !== before.ballsCount ||
        after.preserved.geminiCommentaryCount !== before.geminiCommentaryCount ||
        after.preserved.geminiCacheEntries !== before.geminiCacheEntries ||
        after.preserved.geminiRequestsCount !== before.geminiRequestsCount ||
        after.preserved.matchEndSeq !== before.matchEndSeq
      ) {
        throw Error('Invariant check failed after cleanup')
      }
      return {
        mode: 'applied',
        backup,
        removed: plan.remove,
        remaining: after.keep,
        preserved: after.preserved,
      }
    } finally {
      room.close()
    }
  })
}

export async function provision(repo, command, env, fetchImpl) {
  if (!['admin', 'commentary', 'summaries'].includes(command))
    throw Error('Choose admin, commentary, summaries or cleanup')
  if ((command === 'commentary' || command === 'summaries') && !env.GEMINI_API_KEY)
    throw Error('Missing Gemini configuration')
  return repo.write(async (state, now) => {
    const room = project(
      state,
      now,
      command === 'commentary' || command === 'summaries' ? { env, fetchImpl } : null,
    )
    try {
      let result
      if (command === 'admin') {
        result = await seedAdmin(room.db, env)
      } else if (command === 'summaries') {
        await room.summarize({ cachedOnly: true })
        const existing = room.engine.summaryRows()
        if (existing.length && existing.every((r) => r.provider === 'gemini')) {
          result = 'Already verified ' + existing.length + ' summaries (cached). 0 Gemini requests spent.'
        } else {
          const start = performance.now()
          await room.summarize({ cachedOnly: false })
          const rows = room.engine.summaryRows()
          const verified = rows.filter((r) => r.provider === 'gemini').length
          const ms = +(performance.now() - start).toFixed(3)
          if (rows.length && verified === rows.length) {
            result = 'Verified ' + rows.length + ' summaries in ' + ms + ' ms.'
          } else {
            result =
              'No verified summaries (' +
              verified +
              '/' +
              rows.length +
              ' verified). Deterministic fallback retained.'
          }
        }
      } else {
        const already =
          Array.isArray(state.balls) &&
          state.balls.length > 0 &&
          state.balls.every(
            (d) => d?.source === 'model' && d?.provider === 'gemini' && phrases(d).includes(d.commentary),
          )
        if (already) {
          result = 'Already verified ' + state.balls.length + ' lines (cached). 0 Gemini requests spent.'
        } else {
          // One constrained batch covers all outcomes. The fallback stays live
          // while the batch is pending. Persist cooldown even on a provider error.
          const start = performance.now()
          const cachedOnly = state.balls.map((d) => room.ai.cachedCommentary(d))
          let lines = cachedOnly
          if (!lines.every((line) => line?.provider === 'gemini')) {
            await room.ai.commentary(state.balls[0])
            lines = state.balls.map((d) => room.ai.cachedCommentary(d))
          }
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
          } else {
            result = 'No verified batch. Existing commentary retained.'
          }
        }
      }
      room.save()
      return result
    } finally {
      room.close()
    }
  })
}

function parseCleanupArgs(args) {
  const apply = args.includes('--apply')
  if (apply && args.includes('--dry-run')) throw Error('Choose either --dry-run or --apply')
  const idx = args.indexOf('--backup')
  const backupPath = idx >= 0 ? args[idx + 1] : undefined
  if (idx >= 0 && !backupPath) throw Error('Missing value for --backup')
  const idsIdx = args.indexOf('--ids')
  let ids = []
  if (idsIdx >= 0) {
    const raw = args[idsIdx + 1]
    if (!raw) throw Error('Missing value for --ids')
    ids = raw.split(',').map((part) => {
      const trimmed = part.trim()
      if (!/^\d+$/.test(trimmed)) throw Error('Invalid id in --ids: ' + trimmed)
      return Number(trimmed)
    })
  }
  return { apply, backupPath, ids }
}

if (import.meta.main) {
  let repo
  try {
    repo = await connect()
    const command = process.argv[2]
    if (command === 'cleanup') {
      const result = await cleanup(repo, parseCleanupArgs(process.argv.slice(3)))
      console.log(JSON.stringify(result, null, 2))
    } else {
      const result = await provision(repo, command, process.env)
      console.log(result)
      if (result.startsWith('No verified')) process.exitCode = 1
    }
  } catch (e) {
    const detail = String(e.code || e.status || e.message || '').replace(/[a-z+.-]+:\/\/\S+/gi, '[redacted-url]')
    console.error('Setup failed. Check the database URL, operator inputs and role.', detail)
    process.exitCode = 1
  } finally {
    await repo?.close()
  }
}
