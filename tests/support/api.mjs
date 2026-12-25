import assert from 'node:assert/strict'
export const account = { name: 'Test fan', email: 'sample@example.org', password: 'test-only-pass' }
export const pick = { innings: 2, over: 19, bucket: '6-10' }
export function client({ url }) {
  return async (path, body, token, status = 200, contentType = 'application/json') => {
    const r = await fetch(url + (path.startsWith('/api/') ? path : '/api/matches/demo' + path), {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'content-type': contentType, ...(token ? { authorization: 'Bearer ' + token } : {}) },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    })
    assert.match(r.headers.get('content-type'), /^application\/json\b/)
    const data = await r.json()
    assert.equal(r.status, status, path + ' ' + JSON.stringify(data).slice(0, 130))
    if (status >= 400) assert.ok(typeof data.error === 'string' && data.error.length)
    return data
  }
}
