import test from 'node:test'
import assert from 'node:assert/strict'
import { collectAll, expired, publicFeed } from './run'
import { appReviews, readApi, sendAlerts, worthAlerting } from './outbound'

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
    if (u.includes("name=eq.notify")) return Response.json([])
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

test('alerts go only to real Telegram and Slack addresses, and failures hide the token', async () => {
  const now = Date.now(), seen: string[] = []
  const rows: any[] = [{ lens: 'name', sentiment: 'negative', ts: now, author: 'a', source: 'News', text: 'bad' }, { lens: 'field', sentiment: 'negative', ts: now }, { lens: 'name', sentiment: 'negative', ts: now - 72 * 3600000 }]
  const due = worthAlerting(rows)
  assert.equal(due.length, 1)
  const f = (async (u: any) => { seen.push(String(u)); if (String(u).includes('telegram')) throw new Error('fetch failed ' + u); return new Response('ok') }) as typeof fetch
  const out = await sendAlerts(f, { telegramToken: '123:abcdefghijklmnopqrstuvwxyz', telegramChat: '1', slackUrl: 'https://evil.example.com/x', webhookUrl: 'http://localhost/x' }, due, rows, 'ar')
  assert.equal(seen.length, 1)
  assert.deepEqual(out, { sent: 0, failed: ['Telegram'] })
})

test('appReviews reads stars as sentiment and refuses other addresses', async () => {
  const feed = { feed: { entry: [{ 'im:rating': { label: '1' }, title: { label: 'Broken' }, content: { label: 'crashes' }, id: { label: '9' }, author: { name: { label: 'x' } }, updated: { label: new Date().toISOString() } }] } }
  const got = await appReviews((async () => Response.json(feed)) as typeof fetch, 'eg/123456789')
  assert.equal(got[0].sentiment, 'negative')
  await assert.rejects(appReviews(fetch, 'https://example.com'))
})

test('readApi needs the workspace key and leaves private notes out', async () => {
  const ws = '11111111-1111-1111-1111-111111111111', key = 'k'.repeat(48)
  const f = (async (u: any) => Response.json(String(u).includes('lens_private') ? [{ data: { key } }] : [{ id: 'p', data: { text: 't', note: 'secret' } }])) as typeof fetch
  const env = { url: 'https://db.example.com', serviceKey: 's' }
  const ask = (k: string, w = ws) => readApi(new Request(`https://x.example.com/collect?ws=${w}`, { headers: { 'x-api-key': k } }), env, f)
  assert.equal((await ask('z'.repeat(48))).status, 401)
  assert.equal((await ask(key, 'not-a-uuid')).status, 401)
  assert.deepEqual(await (await ask(key)).json(), { mentions: [{ id: 'p', text: 't' }] })
})
