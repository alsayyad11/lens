import test from 'node:test'
import assert from 'node:assert/strict'
import { collectAll, expired, publicFeed } from './run'

test('expired: only old collected rows without a star or note', () => {
  const now = Date.now(), old = now - 91 * 86400000
  const rows: any[] = [{ id: 'a', origin: 'collector', ts: old }, { id: 'b', origin: 'collector', ts: old, starred: true }, { id: 'c', origin: 'collector', ts: old, note: 'x' }, { id: 'd', ts: old }, { id: 'e', origin: 'collector', ts: now }]
  assert.deepEqual(expired(rows, now), ['a'])
})

test('publicFeed refuses local and numeric hosts', () => {
  assert.ok(publicFeed('https://example.com/feed'))
  for (const u of ['http://localhost/x', 'http://127.0.0.1/x', 'http://[::1]/x', 'http://db.internal/x', 'file:///etc/passwd', 'http://2130706433/']) assert.ok(!publicFeed(u), u)
})

test('collectAll stores Google News mentions once, purges old ones and records status', async () => {
  const docs: any[] = [{ id: 'old', coll: 'posts', data: { origin: 'collector', ts: 1, text: 'old', lens: 'name' } }]
  let sources: any = { bing: { enabled: false }, reddit: { enabled: false }, mastodon: { enabled: false }, news: { enabled: true } }
  const rss = `<rss><channel><item><title>Acme opens a new office</title><link>https://news.example.com/1</link><pubDate>${new Date().toUTCString()}</pubDate></item></channel></rss>`
  const f = (async (input: any, init: any = {}) => {
    const u = String(input)
    if (u.startsWith('https://news.google.com/')) return new Response(rss)
    if (u.startsWith('https://api.gdeltproject.org/')) return new Response('{"articles":[]}')
    if (u.includes('lens_profiles')) return Response.json([{ ws: 'w1', data: { setupDone: true, orgName: 'Acme', handles: [], topics: [] } }, { ws: 'w2', data: { setupDone: false } }])
    if (u.includes('lens_private')) { if (init.method === 'POST') { sources = JSON.parse(init.body).data; return new Response('') } return Response.json([{ data: sources }]) }
    if (init.method === 'DELETE') { const i = docs.findIndex((d) => u.includes(d.id)); docs.splice(i, 1); return new Response('') }
    if (init.method === 'POST') { for (const r of JSON.parse(init.body)) docs.push({ ...r, id: 'n' + docs.length }); return new Response('') }
    return Response.json(docs.filter((d) => u.includes('coll=eq.' + d.coll)))
  }) as typeof fetch
  const env = { url: 'https://db.example.com', serviceKey: 'k' }, pause = async () => {}
  const first = await collectAll(env, f, 1e6, pause)
  assert.deepEqual(first, { workspaces: 1, done: 1, failed: 0, added: 1, removed: 1 })
  assert.equal(docs[0].data.source, 'News')
  assert.equal(sources.status.news.state, 'ok')
  assert.ok(sources.server > 0)
  assert.equal((await collectAll(env, f, 1e6, pause)).added, 0)
})
