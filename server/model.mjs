import fs from 'node:fs'
import { join, resolve } from 'node:path'
import { createHash, randomUUID } from 'node:crypto'
import { getLlama, LlamaCompletion } from 'node-llama-cpp'

// Install the data via the locked npm tarballs. Never run the model distributor's CLI.
function weights() {
  if (process.env.GGUF_FILE) return resolve(process.env.GGUF_FILE)
  const dir = resolve(process.env.MODEL_DIR || 'models')
  fs.mkdirSync(dir, { recursive: true })
  const file = join(dir, 'qwen3-0.6b-q4_k_m.gguf')
  const sha = 'ac2d97712095a558e31573f62f466a3f9d93990898b0ec79d7c974c1780d524a'
  if (!fs.existsSync(file)) {
    const tmp = file + '.' + randomUUID(),
      hash = createHash('sha256')
    try {
      for (let n = 1; n <= 5; n++) {
        const part = fs.readFileSync(
          resolve('node_modules/tripilot-model-qwen-part-' + n + '/artifacts/weights.part'),
        )
        hash.update(part)
        fs.appendFileSync(tmp, part)
      }
      if (hash.digest('hex') !== sha) throw Error('Unexpected model digest')
      fs.renameSync(tmp, file)
    } finally {
      fs.rmSync(tmp, { force: true })
    }
  }
  return file
}
// Apple Silicon ships a Metal build. Other targets use the prebuilt CPU runtime.
const gpu = process.platform === 'darwin' && process.arch === 'arm64' ? 'metal' : false
const llama = await getLlama({ gpu, build: 'never', logLevel: 'error' })
const model = await llama.loadModel({ modelPath: weights() })
const ctx = await model
  .createContext({
    contextSize: 1024,
    threads: Math.min(4, Number(process.env.LLM_THREADS) || 3),
  })
  .catch((error) => {
    // The macOS prebuild contains both Metal and CPU backends. Device selection
    // happens at native library initialization, so a retry needs a fresh worker.
    if (gpu === 'metal' && process.env.GGML_METAL_DEVICES === undefined && process.send) {
      console.warn('Metal context unavailable. Retrying Qwen once on CPU.')
      process.exit(75)
    }
    throw error
  })
const completion = new LlamaCompletion({ contextSequence: ctx.getSequence() })
async function run({ system, input, choices }) {
  const prompt =
    '<|im_start|>system\n' +
    system +
    ' Answer with only the requested text.<|im_end|>\n<|im_start|>user\n' +
    JSON.stringify(input).replaceAll('<', '') +
    '<|im_end|>\n<|im_start|>assistant\n<think>\n\n</think>\n\n'
  const grammar = await llama.createGrammar({
    grammar: 'root ::= ' + choices.map((x) => JSON.stringify(x)).join(' | ') + '\n',
  })
  const result = await completion.generateCompletion(model.tokenize(prompt, true), {
    grammar,
    temperature: choices.length > 2 ? 0.62 : 0,
    maxTokens: 48,
    signal: AbortSignal.timeout(5000),
  })
  if (!choices.includes(result.trim())) throw Error('Unrecognized completion')
  return result.trim()
}
if (process.send) {
  process.on('message', async (job) => {
    try {
      process.send({ id: job.id, value: await run(job), peakKiB: process.resourceUsage().maxRSS })
    } catch (e) {
      console.warn('Inference:', e.message)
      process.send({ id: job.id })
    }
  })
  process.send({ ready: true })
}
