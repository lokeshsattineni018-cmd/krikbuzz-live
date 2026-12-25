// Use a disposable local PostgreSQL database, or the isolated memory double.
import { application } from '../cloud/server.mjs'
import { memory } from '../tests/support/room.mjs'
import { connect } from '../cloud/postgres.mjs'
import { measure } from './load-test.mjs'
const url = process.env.KB_TEST_POSTGRES
if (url && !['localhost', '127.0.0.1'].includes(new URL(url).hostname))
  throw Error('Local test database only')
const repo = url ? await connect(url) : memory()
const a = application(repo)
await new Promise((r) => a.server.listen(0, '127.0.0.1', r))
try {
  await measure('http://127.0.0.1:' + a.server.address().port)
} finally {
  await a.close()
  await repo.close?.()
}
