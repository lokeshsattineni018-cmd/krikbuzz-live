# Chat moderation verification

## Deterministic and second-stage moderation summary (`9325682`)

| Mode / Dataset | True blocks | False pos | Misses | Correct allows | Precision | Recall |
|---|---:|---:|---:|---:|---:|---|
| `tests/moderation.json` (`original`, rules only) | 29 | 0 | 0 | 20 | 100% | 100% |
| `tests/moderation-fresh.json` (`fresh`, rules only) | 16 | 0 | 0 | 14 | 100% | 100% |
| `tests/moderation-extended.json` (`extended`, Hinglish + banter) | 14 | 0 | 0 | 22 | 100% | 100% |
| `tests/moderation-holdout.json` (friend-written 20 lines) | — | — | — | — | Pending | Pending |

Note: `original`, `fresh` (post-edit), and `extended` are regression suites used to verify the rule set. Only `tests/moderation-holdout.json` (to be populated with 20 independent friend-written lines and run once via `node scripts/verify-holdout.mjs` without tuning rules afterward) serves as an uncontaminated holdout estimate.

### Hinglish/English refinement & quota exhaustion behavior

- **Hinglish cricket vocabulary protection:** Hindi cricket terms (`"kya chhakka maara"`, `"chhakka lagao"`, `"छक्का मार दे भाई"`), ordinary names (`"Randi said that was a brilliant six"`, `"Do you know Randi?"`), and undirected sports hyperbole (`"bowler mar jaye"`, `"Fielding ekdum bekaar hai aaj"`, `"Yeh catch jaan le legi yaar!"`) stay allowed (`200`).
- **Target-scoped personal abuse (`0` Gemini calls):** Targeted English insults (`"You have the intelligence of a damp sock."`, `"Shut up you absolute clown"`, `"stfu loser"`) and targeted Hinglish/Devanagari insults & threats (`"Tu apna mu band rakh bekaar insaan, kisi kaam ka nahi hai."`, `"Abe kameene bakwas band kar"`, `"Tu mar ja saale"`, `"Abe tu randi ki aulad"`) return `422` deterministically inside `blocked()`, costing `0` Gemini calls.
- **When Gemini quota is exhausted (`15/15` RPD):** Uncached messages bypass `gemini_cache` and fall through to the narrow targeted regex in `server/ai.mjs` (`/\b(?:you|your|u|tu|tum)\b.*\b(?:pathetic|bin|disgrace|worthless|deserve to suffer|waste of space)\b/i`); unmatched uncached lines fail open as `'filter'` (`200`) rather than silently censoring banter. `blocked('You are a disgrace to humanity')` remains `false` so local Qwen / Gemini second-stage checks exercise that phrase (`tests/moderation.test.mjs`, `scripts/check-ai.mjs`).

## Live Production moderation checks (`https://krikbuzz-live-ten-sandy.vercel.app`)

- **Gemini 2nd-stage live test (`0af80a5`, Phase 2b):** Ambiguous English (`"You have the intelligence of a damp sock."`) & Hinglish (`"Tu apna mu band rakh bekaar insaan, kisi kaam ka nahi hai."`) insults returned `422`, were cached for 30 days in `gemini_cache`, and stayed absent from `GET /chat` and WS listeners; two benign lines returned `200`.
- **Rate-limit & rule isolation (`294f35e`, Phase 5a, `0` Gemini calls):** Sending 6 messages within 10 s using cached safe lines + `"You are a stupid idiot"` returned `[200, 200, 422, 422, 422, 429]`; `u2` rule-blocked `"You are a stupid idiot"` returned `422`; `blockedInHistory: false`, `blockedInWs: false`, `wsChatReceived: 2`.
- **HTTP/WS local isolation tests (`9325682`):** `node --test tests/moderation.test.mjs` verified all `3` datasets (`115` examples total, `0` mistakes, `0` Gemini calls on `extended` blocks), `422` non-storage/non-broadcast, and `429` rolling window recovery across two live WebSocket listeners.
