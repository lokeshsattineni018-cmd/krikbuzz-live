import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { createAI } from '../server/ai.mjs'

export async function evaluateHoldout(file = resolve(import.meta.dirname, '../tests/moderation-holdout.json')) {
  const data = JSON.parse(readFileSync(file, 'utf8'))
  const blockedList = Array.isArray(data.block)
    ? data.block
    : Object.entries(data)
        .filter(([k]) => !['allow', 'note'].includes(k))
        .flatMap(([, rows]) => (Array.isArray(rows) ? rows : []))
  const allowList = Array.isArray(data.allow) ? data.allow : []
  const total = blockedList.length + allowList.length
  if (!total) return { status: 'empty', total: 0 }

  let geminiCalls = 0
  const ai = createAI('gemini', {
    worker: false,
    gemini: {
      enabled: () => false,
      prepare() {
        geminiCalls++
        return { resolve: async () => null }
      },
    },
  })
  try {
    let tp = 0,
      fp = 0,
      fn = 0,
      tn = 0
    const mistakes = []
    for (const [expected, rows] of [
      [true, blockedList],
      [false, allowList],
    ]) {
      for (const text of rows) {
        const verdict = await ai.moderate(text)
        const actual = verdict === 'blocked'
        if (actual) expected ? tp++ : fp++
        else expected ? fn++ : tn++
        if (actual !== expected) mistakes.push({ text, expected, actual })
      }
    }
    return {
      status: 'evaluated',
      total,
      tp,
      fp,
      fn,
      tn,
      precision: tp + fp ? +(tp / (tp + fp)).toFixed(4) : null,
      recall: tp + fn ? +(tp / (tp + fn)).toFixed(4) : null,
      geminiCalls,
      mistakes,
    }
  } finally {
    ai.close()
  }
}

if (import.meta.main) {
  const out = await evaluateHoldout(process.argv[2])
  console.log(JSON.stringify(out, null, 2))
}
