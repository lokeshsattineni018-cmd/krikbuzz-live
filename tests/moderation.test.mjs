import test from 'node:test'
import assert from 'node:assert/strict'
import { createAI } from '../server/ai.mjs'
import fresh from './moderation-fresh.json' with { type: 'json' }
import original from './moderation.json' with { type: 'json' }
import extended from './moderation-extended.json' with { type: 'json' }
import { setup, listen } from './support/app.mjs'
import { client, account } from './support/api.mjs'

for (const [name, set] of Object.entries({ original, fresh, extended })) {
  const blocked = Object.entries(set)
    .filter(([label]) => label !== 'allow')
    .flatMap(([, rows]) => rows)
  const examples = [...blocked, ...set.allow]
  test(
    name + ' labelled chat precision and recall including English, Hinglish, threats, slurs, spam and banter',
    async (t) => {
      const ai = createAI(process.env.TEST_AI === 'local' ? 'local' : 'off')
      t.after(() => ai.close())
      const mistakes = []
      let tp = 0,
        fp = 0,
        fn = 0,
        tn = 0,
        modelSafe = 0
      for (const text of examples) {
        const result = await ai.moderate(text)
        const expected = blocked.includes(text),
          actual = result === 'blocked'
        if (result === 'model') modelSafe++
        if (actual) expected ? tp++ : fp++
        else expected ? fn++ : tn++
        if (expected !== actual) mistakes.push({ text, expected, actual })
      }
      t.diagnostic(
        JSON.stringify({
          tp,
          fp,
          fn,
          tn,
          precision: tp / (tp + fp),
          recall: tp / (tp + fn),
          modelSafe,
          mistakes,
        }),
      )
      assert.deepEqual(mistakes, [])
    },
  )

  test(
    name + ' HTTP moderation never stores or broadcasts rejected texts and the rolling quota recovers',
    async (t) => {
      const app = await setup(t),
        api = client(app)
      const { token } = await api('/api/auth/signup', account)
      const fans = await Promise.all([listen(app, 230), listen(app, 230)])
      const advanceWindow = () => app.db.run("UPDATE limits SET ts=ts-10001 WHERE category='chat'")
      for (const [i, text] of examples.entries()) {
        if (i % 5 === 0) advanceWindow()
        await api('/chat', { text }, token, blocked.includes(text) ? 422 : 200)
        if (i === 4) await api('/chat', { text: 'too early' }, token, 429)
      }
      advanceWindow()
      for (let i = 1; i <= 5; i++) await api('/chat', { text: 'hello ' + i }, token)
      await api('/chat', { text: 'sixth message' }, token, 429)
      advanceWindow()
      await api('/chat', { text: 'back again' }, token)
      const expected = [...set.allow, 'hello 1', 'hello 2', 'hello 3', 'hello 4', 'hello 5', 'back again']
      assert.deepEqual(
        app.db.all('SELECT text FROM chat ORDER BY id').map((r) => r.text),
        expected,
      )
      assert.deepEqual(
        (await api('/chat')).messages.map((m) => m.text),
        expected,
      )
      for (const fan of fans) {
        await fan.until((rows) => rows.some((d) => d.message?.text === 'back again'))
        assert.deepEqual(
          fan.messages.filter((d) => d.type === 'chat').map((d) => d.message.text),
          expected,
        )
      }
    },
  )
}

test('Deterministic abuse rules cost zero Gemini calls, return 422, and never store or broadcast blocked chat', async (t) => {
  let geminiCalls = 0
  const app = await setup(t)
  const api = client(app)
  const { token } = await api('/api/auth/signup', account)
  const fan = await listen(app, 230)

  const ai = createAI('gemini', {
    worker: false,
    gemini: {
      enabled: () => true,
      prepare() {
        geminiCalls++
        return { resolve: async () => null }
      },
    },
  })
  t.after(() => ai.close())

  for (const text of [...extended.abuse, ...extended.hinglish]) {
    assert.equal(await ai.moderate(text), 'blocked')
    await api('/chat', { text }, token, 422)
    app.db.run("UPDATE limits SET ts=ts-10001 WHERE category='chat'")
  }
  assert.equal(geminiCalls, 0)

  for (const text of ['kya chhakka maara', 'Randi said nice six', 'bowler mar jaye']) {
    await api('/chat', { text }, token, 200)
    app.db.run("UPDATE limits SET ts=ts-10001 WHERE category='chat'")
  }
  await fan.until((rows) => rows.some((d) => d.message?.text === 'bowler mar jaye'))
  assert.deepEqual(
    app.db.all('SELECT text FROM chat ORDER BY id').map((r) => r.text),
    ['kya chhakka maara', 'Randi said nice six', 'bowler mar jaye'],
  )
  assert.deepEqual(
    fan.messages.filter((d) => d.type === 'chat').map((d) => d.message.text),
    ['kya chhakka maara', 'Randi said nice six', 'bowler mar jaye'],
  )
})

test('Private staging runner checks both label sets with two listeners', async (t) => {
  const { verifyModeration } = await import('../scripts/verify-moderation.mjs')
  const app = await setup(t)
  await verifyModeration(
    app.url,
    (s) => t.diagnostic(s),
    () => app.db.run("UPDATE limits SET ts=ts-10001 WHERE category='chat'"),
  )
})
