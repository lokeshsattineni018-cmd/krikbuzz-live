# Chat moderation verification

The labelled regression set in tests/moderation.json contains explicit abuse and slurs. It includes English and Hinglish, punctuation and digit substitutions, personal threats, promotional spam, criticism of play, chants and cricket metaphors. The filter was tuned on these examples. This is not a held-out accuracy estimate.

| Mode on 25 December 2026 | True blocks | Wrong blocks | Missed blocks | Correct allows | Precision | Recall |
|---|---:|---:|---:|---:|---:|---:|
| Rules only | 29 | 0 | 0 | 20 | 100% | 100% |
| Rules plus local Qwen CPU | 29 | 0 | 0 | 20 | 100% | 100% |

No remaining mistakes in this set. During probing, the article in “you are a worthless piece of garbage” bypassed the initial rule. Qwen rejected it. The filter now covers it too. Rules catch all 29 positives before inference. Qwen accepted all 20 harmless examples. A separate model-only insult check passed in npm run test:ai. These numbers describe the combined path, not Qwen alone. Unseen spellings, dialects, sarcasm and ambiguous sports metaphors need continued review.

```sh
node --test tests/moderation.test.mjs
GGML_METAL_DEVICES=0 TEST_AI=local node --test tests/moderation.test.mjs
```

This runner used the additional Node flag `--import ./tests/support/streams.mjs` before `--test`. The HTTP test submits all labels with inference off, checks every rejection for 422, and compares the exact allowed list with SQLite, chat history and two live listeners. An authenticated fan has five attempts per rolling ten seconds, including blocked submissions. The sixth returns 429. The test ages the disposable quota rows by 10,001 ms to verify recovery without sleeping.

## 26 December 2026 • separate language sample

Before editing the rules I labelled 30 additional lines in tests/moderation-fresh.json. The 16 positive labels cover direct abuse, Hinglish, threats, slurs and spam. The 14 negative labels include criticism and cricket metaphors.

| Local scoring path | Set | True blocks | Wrong blocks | Misses | Correct allows | Precision | Recall |
|---|---|---:|---:|---:|---:|---:|---:|
| Rules before edits | Original 49 | 29 | 0 | 0 | 20 | 100% | 100% |
| Rules before edits | Unseen 30 | 12 | 0 | 4 | 14 | 100% | 75% |
| Rules after edits | Original 49 | 29 | 0 | 0 | 20 | 100% | 100% |
| Rules after edits | Additional 30 | 16 | 0 | 0 | 14 | 100% | 100% |
| Rules + CPU Qwen after edits | Original 49 | 29 | 0 | 0 | 20 | 100% | 100% |
| Rules + CPU Qwen after edits | Additional 30 | 16 | 0 | 0 | 14 | 100% | 100% |

The four misses were a Hindi insult with a combining vowel, two first-person threats and a pitch for fixed-match tips. Narrow threat and solicitation rules now cover these. The Devanagari check runs before mark removal. Only the first evaluation of the new sample estimates performance on unseen language. All post-edit rows describe regression tests. Rules intercepted every positive. Qwen accepted all 34 negative examples across both sets.

Both HTTP regressions ran over paired streams with inference off. All 45 blocks returned 422, with no blocked text in SQLite, history or either listener. Each quota counted blocked attempts and returned 429 on attempt six. Tests advanced isolated timestamps to verify recovery. The separate staging runner also passed locally. No public or hosted storage checks ran.

Use only a disposable, isolated environment with the release build and no public readers. A missed block would publish offensive text. Run `node scripts/verify-moderation.mjs "$STAGING" --private-staging`. It creates one fan, checks both sets, waits between groups, and reports mistake indices, history and listener results. Confirm retained rows independently in the staging database before claiming a storage pass. On the Vercel adapter inspect only counts of test-user messages in the state snapshot. Never export the snapshot because it contains credential material.
