import test from 'node:test'
import assert from 'node:assert/strict'
import { setup } from './support/app.mjs'

test('Production static gzip preserves decoded bytes, identity fallback and private API policy', async (t) => {
  const { url } = await setup(t, { production: true })
  for (const path of ['/', '/styles.css', '/app.js', '/views.js']) {
    const get = (accept) => fetch(url + path, { headers: { 'accept-encoding': accept } })
    const gz = await get('gzip, deflate')
    const plain = await get('br, gzip;q=0')
    assert.equal(gz.headers.get('content-encoding'), 'gzip')
    assert.match(gz.headers.get('vary'), /Accept-Encoding/i)
    assert.equal(plain.headers.get('content-encoding'), null)
    assert.equal(await gz.text(), await plain.text())
  }
  const api = await fetch(url + '/api/auth/me')
  assert.equal(api.headers.get('cache-control'), 'no-store')
  assert.equal(api.headers.get('content-encoding'), null)
})
