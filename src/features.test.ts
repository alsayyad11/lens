import { toneAI } from './ai'
import { test, describe } from 'node:test'
import assert from 'node:assert/strict'
import { emotionOf, healthScore, intentOf, isCorrected, isMuted, langOf, searchMatch, influencers, heatmap, themes, timeToHandle } from './analyze'
import { growthActions } from './insights'
import { isDemoPost, isSampleWorkspace, trackedNames, viewOf } from './sample'
import { classify, topTags, topWords } from './nlp'
import { execFileSync } from 'node:child_process'
import { PLANS, yearly } from './plans'
import { collectItems, freshRows, gdelt, mergeStatus, relevant, targets, UNREADABLE } from './collect'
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

test('the landing page shows the plans, prices and taglines of src/plans.json', () => {
  assert.match(execFileSync(process.execPath, ['scripts/plans.mjs', '--check'], { encoding: 'utf8' }), /shows the plans/)
  assert.deepEqual(PLANS.map((p) => [p.id, p.price, yearly(p)]), [['basic', 49, 490], ['pro', 99, 990], ['business', 249, 2490]])
})

describe('the words people use', () => {
  test('filler is dropped in both languages, whatever the spelling', () => {
    assert.deepEqual(topWords(['Anyone can take a real break', 'على فكرة اللي حصل ده كله عشان التوصيل', 'والناس بتقول إن التوصيل اتأخر']).map((w) => w.word).filter((w) => ['anyone', 'take', 'real', 'علي', 'اللي', 'عشان', 'كله', 'ان', 'والناس'].includes(w)), [])
  })
  test('a word is shown the way people wrote it, and counted once for every spelling', () => {
    const [w] = topWords(['أحمد رد', 'أحمد شرح', 'احمد كتب'])
    assert.deepEqual([w.word, w.label, w.count], ['احمد', 'أحمد', 3])
    assert.deepEqual(topTags(['#ProductAudit now', 'my #ProductAudit', '#productaudit'], 3), [{ word: '#ProductAudit', count: 3 }])
  })
  test('the tracked name is not a topic, in the cloud or in the themes', () => {
    const ps = ['Nile Roast delivery was late', 'late delivery from Nile Roast', '#NileRoast delivery'].map((text, i) => post({ id: String(i), text, sentiment: 'negative' }))
    assert.deepEqual(topWords(ps.map((p) => p.text), 5, ['Nile Roast', 'nileroast']).map((w) => w.label), ['delivery', 'late'])
    assert.deepEqual(themes(ps, ['Nile Roast', 'nileroast']).map((w) => [w.label, w.negShare]), [['delivery', 1], ['late', 1]])
  })
})

describe('advice about one lens', () => {
  const day = 86400000, coffee = (n: number, ago: number) => Array.from({ length: n }, (_, i) => post({ id: `f${ago}-${i}`, lens: 'field', text: 'good #coffee', ts: Date.now() - ago * day }))
  const mine = [post({ id: 'n', sentiment: 'negative', urgent: true, reach: 9000 })]
  test('Field Lens gets advice about the field only', () => {
    const acts = growthActions(profile, [...mine, ...coffee(4, 1)], [], false, 7, 'field')
    assert.deepEqual(acts.map((a) => [a.lens, a.kind]), [['field', 'content']])
    assert.ok(growthActions(profile, [...mine, ...coffee(4, 1)], [], false, 7, 'name').every((a) => a.lens === 'name'))
  })
  test('growth is only claimed against a period that has posts', () => {
    assert.match(growthActions(profile, coffee(4, 1), [], false, 7, 'field')[0].why, /came up in 4 posts/)
    assert.match(growthActions(profile, [...coffee(8, 1), ...coffee(5, 9)], [], false, 7, 'field')[0].why, /from 5 to 8 posts/)
  })
})

describe('demo posts and real ones are never on the same screen', () => {
  test('a post with no origin is a demo post only in the ready-made workspace', () => {
    assert.ok(isDemoPost({ origin: 'demo' }, false)); assert.ok(!isDemoPost({}, false)); assert.ok(isDemoPost({}, true)); assert.ok(!isDemoPost({ origin: 'collector' }, true))
    assert.deepEqual(trackedNames(null), []); assert.ok(trackedNames({ ...profile, handles: ['ahmdalsayyad'] }).includes('أحمد الصياد')); assert.ok(!trackedNames(profile).includes('أحمد الصياد'))
    assert.ok(isSampleWorkspace({ handles: ['ahmdalsayyad'] })); assert.ok(isSampleWorkspace({ handles: [], sampleVersion: 'x' })); assert.ok(!isSampleWorkspace(profile)); assert.ok(!isSampleWorkspace(null))
  })
  test('which one shows: the choice first, then the real ones', () => {
    assert.equal(viewOf(0, 0, false, 'demo'), 'mine') // nothing to show in the demo any more
    assert.equal(viewOf(10, 0, false, null), 'demo')
    assert.equal(viewOf(10, 3, false, null), 'mine')
    assert.equal(viewOf(10, 3, true, null), 'demo')
    assert.equal(viewOf(10, 0, false, 'mine'), 'mine')
    assert.equal(viewOf(10, 3, false, 'demo'), 'demo')
  })
})

test('a source that fails keeps the time it last worked', () => {
  const first = mergeStatus(undefined, { reddit: { state: 'ok', last: 100, count: 2 } })
  assert.equal(first.reddit.lastOk, 100)
  const failed = mergeStatus(first, { reddit: { state: 'failed', last: 200, count: 0, message: 'x' }, gdelt: { state: 'failed', last: 200 } })
  assert.deepEqual([failed.reddit.last, failed.reddit.lastOk, 'lastOk' in failed.gdelt], [200, 100, false])
  assert.equal(mergeStatus(failed, { reddit: { state: 'failed', last: 300 } }).reddit.lastOk, 100)
  // saved before this time was kept: the last run that worked is still known
  assert.equal(mergeStatus({ news: { state: 'ok', last: 50 } }, { news: { state: 'failed', last: 60 } }).news.lastOk, 50)
})

describe('time to handle', () => {
  const NOW = Date.UTC(2026, 11, 20), H = 36e5, D = 24 * H
  const done = (hours: number, daysAgo: number, o: Partial<Post> = {}) => post({ handled: true, openedAt: NOW - daysAgo * D - hours * H, handledAt: NOW - daysAgo * D, ...o })
  test('is the middle value of each week, not the average', () => {
    const r = timeToHandle([...[1, 2, 3, 4, 100].map((h) => done(h, 1)), ...[2, 4, 6, 8, 10, 12].map((h) => done(h, 9))], NOW)
    assert.deepEqual(r, { now: { n: 5, median: 3 * H }, before: { n: 6, median: 7 * H } })
  })
  test('leaves out mentions with no times, and needs five', () => {
    const old = Array.from({ length: 9 }, () => post({ handled: true }))
    assert.deepEqual(timeToHandle([...old, ...[1, 2, 3, 4].map((h) => done(h, 1))], NOW).now, { n: 4, median: null })
  })
  test('a mention opened again is not counted', () => {
    assert.equal(timeToHandle([done(1, 1, { handled: false, handledAt: 0 })], NOW).now.n, 0)
  })
})

test('a corrected reading counts only while it differs from what LENS read', () => {
  const read = { sentiment: 'negative' as const, urgent: true }
  assert.equal(isCorrected(post({ sentiment: 'negative', urgent: true })), false)
  assert.equal(isCorrected(post({ sentiment: 'positive', urgent: false, read })), true)
  assert.equal(isCorrected(post({ sentiment: 'negative', urgent: true, read })), false)
})
