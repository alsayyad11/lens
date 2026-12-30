import { toneAI } from './ai'
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { emotionOf, healthScore, intentOf, isMuted, langOf, searchMatch, influencers, heatmap } from './analyze'
import { classify } from './nlp'
import { PLANS } from './plans'
import { collectItems, freshRows, gdelt, relevant, targets, UNREADABLE } from './collect'
import { EMPTY_SOURCES, type Post, type Profile } from './types'

const post = (p: Partial<Post>): Post => ({ id: '1', lens: 'name', author: 'a', source: 'X', text: '', sentiment: 'neutral', reach: 0, reactions: 0, ts: Date.now(), ...p })
const profile: Profile = { accountType: 'individual', fullName: 'Nile Roast', orgName: 'Nile Roast', role: '', handles: ['Nile Roast'], topics: ['#coffee'], setupDone: true, lang: 'en' }

describe('sentiment uses whole words', () => {
  test('"issue", "related" and "badge" are not complaints', () => {
    for (const t of ['A new issue of our magazine', 'Related reading', 'Get your badge']) assert.deepEqual(classify(t), { sentiment: 'neutral', urgent: false })
  })
  test('real complaints still count, in both languages', () => {
    assert.equal(classify('They are late and rude').sentiment, 'negative')
    assert.equal(classify('طلبي اتأخر ومحدش رد').sentiment, 'negative')
    assert.equal(classify('I will sue, this is a scam').urgent, true)
  })
})

describe('reading a mention', () => {
  test('intent', () => {
    assert.equal(intentOf({ text: 'Looking for a coffee subscription', sentiment: 'neutral' }), 'buying')
    assert.equal(intentOf({ text: 'حد يرشح محمصة كويسة؟', sentiment: 'neutral' }), 'buying')
    assert.equal(intentOf({ text: 'Do you ship to Giza?', sentiment: 'neutral' }), 'question')
    assert.equal(intentOf({ text: 'Rude support', sentiment: 'negative' }), 'complaint')
    assert.equal(intentOf({ text: 'Lovely', sentiment: 'positive' }), 'praise')
  })
  test('emotion', () => {
    assert.equal(emotionOf('This is a scam, I hate it'), 'anger')
    assert.equal(emotionOf('شكرا جدا، تسلموا'), 'gratitude')
    assert.equal(emotionOf('والقهوة تحفة'), 'joy')
    assert.equal(emotionOf('Opening hours are 9 to 5'), null)
  })
  test('language', () => { assert.equal(langOf('قهوة ممتازة من Nile'), 'ar'); assert.equal(langOf('great coffee'), 'en') })
})

describe('search', () => {
  const text = 'Nile Roast cold brew is great'
  test('words, phrases, OR and exclusion', () => {
    assert.ok(searchMatch(text, ''))
    assert.ok(searchMatch(text, 'brew great'))
    assert.ok(searchMatch(text, '"cold brew"'))
    assert.ok(!searchMatch(text, '"brew cold"'))
    assert.ok(searchMatch(text, 'tea OR brew'))
    assert.ok(!searchMatch(text, 'brew -great'))
    assert.ok(searchMatch(text, '-tea'))
  })
  test('muted words and authors', () => {
    assert.ok(isMuted({ text, author: 'x' }, ['cold brew']))
    assert.ok(isMuted({ text, author: 'Spam Bot' }, ['spam bot']))
    assert.ok(!isMuted({ text, author: 'x' }, ['tea']))
  })
})

describe('scores', () => {
  test('no score under five mentions', () => assert.equal(healthScore([post({})]), null))
  test('handling complaints raises the score, stays within 0 to 100', () => {
    const bad = Array.from({ length: 6 }, () => post({ sentiment: 'negative', urgent: true }))
    const open = healthScore(bad)!.score, done = healthScore(bad.map((p) => ({ ...p, handled: true })))!.score
    assert.equal(open, 0); assert.equal(done, 40)
    assert.equal(healthScore(Array.from({ length: 5 }, () => post({ sentiment: 'positive' })))!.score, 100)
  })
  test('influence ranks reach above a silent account; heatmap counts every post', () => {
    const ps = [post({ author: 'big', reach: 90000 }), post({ author: 'small', reach: 10 })]
    assert.equal(influencers(ps)[0].author, 'big')
    assert.equal(heatmap(ps).flat().reduce((a, b) => a + b, 0), 2)
  })
})

describe('browser collection', () => {
  test('targets cover name, field and peers', () => {
    assert.deepEqual(targets(profile, [{ id: 'p1', name: 'Delta Beans', links: {} }]).map((t) => t.lens), ['name', 'field', 'peer'])
  })
  test('relevance drops results that do not contain the term, honouring exclusions', () => {
    assert.ok(relevant('I love Product Management', '#ProductManagement'))
    assert.ok(relevant('new #productmanagement thread', '#ProductManagement'))
    assert.ok(!relevant('unrelated text', 'Nile Roast'))
    assert.ok(!relevant('growth hacking tips', 'growth -hacking'))
  })
  test('GDELT keeps a body-only match for your name, not for an unclear peer', async () => {
    const f = (async () => ({ ok: true, status: 200, text: async () => JSON.stringify({ articles: [{ url: 'https://n.example/b', title: 'Local firms grow', domain: 'n.example', seendate: '20261224T101500Z' }] }) })) as unknown as typeof fetch
    const mine = await gdelt(f, [{ lens: 'name', term: 'Nile Roast' }], false)
    assert.equal(mine.length, 1); assert.ok(mine[0].summary)
    assert.equal((await gdelt(f, [{ lens: 'peer', term: 'Delta', peerId: '1' }, { lens: 'peer', term: 'Sigma', peerId: '2' }], false)).length, 0)
  })
  test('one failing source does not stop the others, and nothing is stored twice', async () => {
    const f = (async (url: string) => {
      if (url.includes('mastodon')) return { ok: false, status: 503, text: async () => '' }
      if (url.includes('algolia')) return { ok: true, status: 200, text: async () => JSON.stringify({ hits: [{ objectID: '7', author: 'bob', title: 'Nile Roast is great', created_at_i: Math.floor(Date.now() / 1000) }] }) }
      return { ok: true, status: 200, text: async () => JSON.stringify({ articles: [{ url: 'https://n.example/a', title: 'Nile Roast opens', domain: 'n.example', seendate: '20261224T101500Z' }] }) }
    }) as unknown as typeof fetch
    const cfg = { ...EMPTY_SOURCES, hackernews: { enabled: true }, reddit: { enabled: false } }
    const run = await collectItems(cfg, { ...profile, topics: [] }, [], f, async () => {})
    assert.equal(run.status.mastodon.state, 'failed')
    assert.equal(run.status.hackernews.state, 'ok')
    assert.equal(run.status.gdelt.count, 1)
    const rows = freshRows(run.items, [])
    assert.equal(rows.length, 2)
    assert.ok(rows.every((r) => r.origin === 'collector' && !('peerId' in r)))
    assert.equal(freshRows(run.items, rows.map((r, i) => ({ ...r, id: String(i) }))).length, 0)
    assert.equal(freshRows(run.items, [], ['great']).length, 1)
  })
})

test('toneAI keeps only valid labels and never runs with AI off', async () => {
  const posts = [{ id: 'a', text: 'x' }, { id: 'b', text: 'y' }] as any
  const ask = (async () => 'Here: [{"n":0,"s":"negative"},{"n":1,"s":"angry"},{"n":7,"s":"positive"}]') as any
  assert.deepEqual(await toneAI({ provider: 'gemini', key: 'k', model: '' }, posts, ask), [{ id: 'a', sentiment: 'negative' }])
  await assert.rejects(toneAI({ provider: 'none', key: '', model: '' }, posts, ask), /AI is off/)
})

test('a busy GDELT is retried twice, then reported in plain words', async () => {
  let calls = 0
  const waits: number[] = []
  const busy = (async () => { calls++; throw new TypeError('Failed to fetch') }) as any
  const cfg = { ...EMPTY_SOURCES, reddit: { enabled: false }, mastodon: { enabled: false } }
  const run = await collectItems(cfg, { orgName: 'Acme', handles: [], topics: [] } as any, [], busy, async (ms) => { waits.push(ms) })
  assert.equal(calls, 3)
  assert.deepEqual(waits, [8000, 20000])
  assert.equal(run.status.gdelt.message, UNREADABLE)
})

test('the landing page lists the same plans as the app', () => {
  const html = readFileSync('landing/index.html', 'utf8'), at = html.indexOf('<section id="plans">')
  const text = html.slice(at, html.indexOf('<section id="faq"', at)).split(/<[^>]+>/).map((x) => x.trim()).filter(Boolean)
  const listed = text.filter((x, i) => text[i - 1] === '✓')
  assert.deepEqual(listed, PLANS.flatMap((p) => p.features))
})
