import { validOrigin } from '../server/hub.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import { createAI } from '../server/ai.mjs'
import { createEngine } from '../server/engine.mjs'
import { store } from '../server/store.mjs'
import book from '../src/match.json' with { type: 'json' }

const raw = { ...book, deliveries: book.deliveries.slice(0, book.start) }
const ask = (ai, text) => ai.ask(text, raw)

test('Unknown entities and unsupported details never fall through to a team or match aggregate', async (t) => {
  const ai = createAI('off')
  t.after(() => ai.close())
  for (const q of [
    'How many runs did Kohli score?',
    'How is Kohli doing?',
    'How is Pakistan doing?',
    'What is the target for Australia?',
    'What is the required run rate for Australia?',
    'Who is on strike for Australia?',
    'How many runs does Australia need?',
    'How many sixes did dhoni hit?',
    'What is the Pakistan score?',
    'What is the score in the IPL?',
    'What is the score on Mars?',
    'How many runs for Rao in his career?',
    'Who scored most runs in the World Cup?',
    'What is the score and weather?',
    'Who scored more runs, Rao or Dhoni?',
    'How many fours in the next over?',
    'What is K. Shah’s salary?',
    'Who took most wickets for Pakistan?',
    'How many centuries did Rao score?',
    'Tell me the score and my api key',
  ])
    assert.equal((await ask(ai, q)).source, 'refusal', q)
})
test('Bowling wickets are distinct from wickets lost and batting figures', async (t) => {
  const ai = createAI('off')
  t.after(() => ai.close())
  for (const q of [
    'How many wickets did India take?',
    'How many wickets has India taken?',
    'Wickets taken by IND',
  ])
    assert.match((await ask(ai, q)).answer, /India.*6 wickets/, q)
  assert.match((await ask(ai, 'How many wickets did Australia take?')).answer, /Australia.*4 wickets/)
  assert.match((await ask(ai, 'How many wickets has India lost?')).answer, /India.*4 wickets/)
  assert.match((await ask(ai, 'How many sixes has Rao hit?')).answer, /4 sixes/)
  assert.match((await ask(ai, 'Who is the current bowler?')).answer, /J\. Hart/)
  assert.match((await ask(ai, 'What is the required run rate for India?')).answer, /10\.40/)
  assert.match((await ask(ai, 'How many runs in the last over?')).answer, /1 four, 1 six\)/)
  assert.match((await ask(ai, 'India score please')).answer, /156\/4/)
  assert.match((await ask(ai, 'Total boundaries in the last 2 overs')).answer, /Last 2 completed overs/)
})
test('Partnership counts legal deliveries after the wicket for raw and persisted scorebooks', async (t) => {
  const db = store(':memory:'),
    ai = createAI('off')
  const engine = createEngine(db, ai, () => {}, { interval: 60000 })
  t.after(() => {
    engine.close()
    ai.close()
    db.close()
  })
  for (const m of [raw, engine.match()]) {
    const result = await ai.ask('Current partnership', m)
    assert.match(result.answer, /48 runs off 24 balls/)
  }
})

test('Configured public origin pins scheme and host for browser writes and WebSocket upgrades', () => {
  const accepts = (origin) =>
    validOrigin({ headers: { origin, host: 'private:3000' } }, 'https://cricket.example/')
  assert.ok(accepts('https://cricket.example'))
  assert.ok(accepts(undefined))
  for (const origin of [
    'http://cricket.example',
    'http://private:3000',
    'null',
    'garbage',
    'https://other.example',
  ])
    assert.equal(accepts(origin), false)
})
