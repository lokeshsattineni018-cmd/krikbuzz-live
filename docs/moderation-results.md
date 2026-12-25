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
