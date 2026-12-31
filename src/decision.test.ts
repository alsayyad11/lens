import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { allocateCollection, buildCandidates, forecastTopics, goalOf, linearFit, minutesFor, moreTime, nothingFits, overdue, planDecision, priorityScore, rankMentions, selectActions, GOALS, type Candidate } from './decision'
import { readToday, START } from './limits'
import { dayOf, readPlan, shouldAsk, startPlan, stillOpen } from './followup'
import type { Post, Profile } from './types'


const expect = (a: any) => ({
  toBe: (b: any) => assert.equal(a, b),
  toEqual: (b: any) => assert.deepEqual(a, b),
  toBeCloseTo: (b: number, d = 2) => assert.ok(Math.abs(a - b) < 10 ** -d / 2 + 1e-12, `${a} not close to ${b}`),
  toBeGreaterThan: (b: number) => assert.ok(a > b, `${a} <= ${b}`),
  toBeGreaterThanOrEqual: (b: number) => assert.ok(a >= b, `${a} < ${b}`),
  toBeLessThan: (b: number) => assert.ok(a < b, `${a} >= ${b}`),
  toBeLessThanOrEqual: (b: number) => assert.ok(a <= b, `${a} > ${b}`),
  toBeUndefined: () => assert.equal(a, undefined),
  toHaveLength: (n: number) => assert.equal(a.length, n),
})

const NOW = Date.UTC(2026, 11, 5, 12)
const DAY = 864e5
let n = 0
const post = (o: Partial<Post>): Post => ({ id: `p${n++}`, lens: 'name', author: 'a', source: 'X', text: 'x', sentiment: 'neutral', reach: 0, reactions: 0, ts: NOW, ...o })

// small deterministic PRNG so the property tests are reproducible
const rng = (seed: number) => () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 2 ** 32)

describe('linearFit', () => {
  it('recovers an exact line with R² = 1', () => {
    const f = linearFit([1, 3, 5, 7, 9])
    expect(f.slope).toBeCloseTo(2); expect(f.intercept).toBeCloseTo(1); expect(f.r2).toBeCloseTo(1)
  })
  it('handles flat and tiny series', () => {
    expect(linearFit([4, 4, 4]).slope).toBe(0)
    expect(linearFit([]).slope).toBe(0)
  })
})

describe('forecastTopics', () => {
  const field = (text: string, daysAgo: number, k = 1) => Array.from({ length: k }, () => post({ lens: 'field', text, ts: NOW - daysAgo * DAY - 3600e3 }))
  it('flags a growing topic as rising and a flat one as not', () => {
    const posts = [...[13, 11, 9, 7, 5, 3, 2, 1, 0].flatMap((d, i) => field('AI agents are everywhere', d, 1 + Math.floor(i / 2))), ...[12, 8, 4, 0].flatMap((d) => field('coffee prices', d))]
    const [a, b] = ['AI agents', 'coffee'].map((t) => forecastTopics(posts, [t], NOW)[0])
    expect(a.rising).toBe(true); expect(a.growth).toBeGreaterThan(1.25); expect(a.forecast).toHaveLength(7)
    expect(b.rising).toBe(false)
  })
  it('never predicts negative volume', () => {
    const posts = [13, 12, 11, 10].flatMap((d) => field('fading topic', d, 3))
    const [f] = forecastTopics(posts, ['fading topic'], NOW)
    expect(f.forecast.every((x) => x >= 0)).toBe(true)
  })
})

describe('priority', () => {
  it('ranks an urgent, negative, high-reach mention above a calm one', () => {
    const hot = post({ sentiment: 'negative', urgent: true, reach: 500_000 }), calm = post({ sentiment: 'positive', reach: 500_000 })
    expect(priorityScore(hot, NOW)).toBeGreaterThan(priorityScore(calm, NOW))
    expect(rankMentions([calm, hot], NOW)[0].post).toBe(hot)
  })
  it('sinks handled mentions and decays with age', () => {
    const open = post({ sentiment: 'negative', reach: 1e5 })
    expect(priorityScore({ ...open, handled: true }, NOW)).toBeLessThan(priorityScore(open, NOW) / 5)
    expect(priorityScore({ ...open, ts: NOW - 10 * DAY }, NOW)).toBeLessThan(priorityScore(open, NOW))
  })
  it('stays within 0..100', () => {
    const s = priorityScore(post({ sentiment: 'negative', urgent: true, reach: 1e9 }), NOW)
    expect(s).toBeGreaterThan(0); expect(s).toBeLessThanOrEqual(100)
  })
})

const cand = (id: string, value: number, minutes: number, cost = 0): Candidate => ({ id, kind: 'reply', title: id, why: '', value, minutes, cost })
const brute = (cs: Candidate[], m: number, b: number) => {
  let best = 0
  for (let mask = 0; mask < 1 << cs.length; mask++) { let v = 0, t = 0, c = 0; for (let i = 0; i < cs.length; i++) if (mask & (1 << i)) { v += cs[i].value; t += cs[i].minutes; c += cs[i].cost } if (t <= m && c <= b && v > best) best = v }
  return best
}

describe('selectActions (exact knapsack)', () => {
  it('beats the greedy-by-value plan when value order is misleading', () => {
    const cs = [cand('big', 10, 60), cand('a', 6, 30), cand('b', 6, 30)]
    const s = selectActions(cs, { minutes: 60, budget: 0 })
    expect(s.value).toBe(12); expect(s.greedyValue).toBe(10); expect(s.chosen.map((c) => c.id).sort()).toEqual(['a', 'b'])
  })
  it('respects both the time and the budget limit', () => {
    const cs = [cand('x', 50, 10, 80), cand('y', 20, 10, 10), cand('z', 15, 10, 10)]
    const s = selectActions(cs, { minutes: 30, budget: 25 })
    expect(s.minutes).toBeLessThanOrEqual(30); expect(s.cost).toBeLessThanOrEqual(25); expect(s.chosen.map((c) => c.id).sort()).toEqual(['y', 'z'])
  })
  it('matches brute force on 200 random instances', () => {
    const r = rng(7)
    for (let k = 0; k < 200; k++) {
      const cs = Array.from({ length: 4 + Math.floor(r() * 7) }, (_, i) => cand(`c${i}`, 1 + Math.floor(r() * 40), 1 + Math.floor(r() * 30), Math.floor(r() * 60)))
      const m = 20 + Math.floor(r() * 60), b = Math.floor(r() * 100)
      const s = selectActions(cs, { minutes: m, budget: b })
      expect(s.value).toBeCloseTo(brute(cs, m, b), 6)
      expect(s.value).toBeGreaterThanOrEqual(s.greedyValue - 1e-9)
    }
  })
  it('returns an empty plan when nothing fits', () => {
    expect(selectActions([cand('a', 5, 100)], { minutes: 10, budget: 0 }).chosen).toEqual([])
  })
})

describe('the rules the plan cannot break', () => {
  const urgent = (id: string, value = 10): Candidate => ({ ...cand(id, value, 5), must: true, group: id })
  const ad: Candidate = { ...cand('ad', 90, 10, 50), kind: 'boost', group: 'star' }, thanks: Candidate = { ...cand('thanks', 56, 10), kind: 'amplify', group: 'star' }
  it('takes the urgent mentions first, even when something else is worth more', () => {
    const s = selectActions([cand('idea', 95, 45), urgent('u1'), urgent('u2')], { minutes: 45, budget: 0 })
    expect(s.chosen.map((c) => c.id)).toEqual(['u1', 'u2'])
  })
  it('fills a very short time with urgent mentions, the most valuable ones', () => {
    const s = selectActions([urgent('u1', 10), urgent('u2', 30), urgent('u3', 20), cand('idea', 95, 10)], { minutes: 10, budget: 0 })
    expect(s.chosen.map((c) => c.id)).toEqual(['u2', 'u3'])
  })
  it('has no paid boost while an urgent mention is open, and says it held one', () => {
    const held = selectActions([ad, urgent('u1')], { minutes: 60, budget: 100 }), free = selectActions([ad], { minutes: 60, budget: 100 })
    expect(held.chosen.map((c) => c.id)).toEqual(['u1']); expect(held.boostHeld).toBe(true); expect(held.cost).toBe(0)
    expect(free.chosen.map((c) => c.id)).toEqual(['ad']); expect(free.boostHeld).toBe(false)
  })
  it('does not offer to buy the held boost when nothing else fits', () => {
    expect(nothingFits([ad, { ...urgent('u1'), minutes: 20 }], { minutes: 10, budget: 0 })).toEqual({ minutes: 20, budget: 0 })
  })
  it('never takes two actions on the same post', () => {
    expect(selectActions([ad, thanks], { minutes: 60, budget: 100 }).chosen.map((c) => c.id)).toEqual(['ad'])
    expect(selectActions([ad, thanks], { minutes: 60, budget: 0 }).chosen.map((c) => c.id)).toEqual(['thanks'])
  })
  it('matches a check of every combination under all three rules, on 200 random plans', () => {
    const r = rng(11)
    for (let k = 0; k < 200; k++) {
      const cs = Array.from({ length: 4 + Math.floor(r() * 7) }, (_, i): Candidate => { const x = r(); return { ...cand(`c${i}`, 1 + Math.floor(r() * 40), 1 + Math.floor(r() * 30), Math.floor(r() * 60)), kind: x > 0.8 ? 'boost' : 'reply', ...(x < 0.2 ? { must: true } : {}), ...(r() < 0.6 ? { group: `g${Math.floor(r() * 3)}` } : {}) } })
      const m = 5 + Math.floor(r() * 70), b = Math.floor(r() * 100), hot = cs.some((c) => c.must)
      let most = 0, best = 0 // urgent ones first, then value
      for (let mask = 0; mask < 1 << cs.length; mask++) {
        const set = cs.filter((_, i) => mask & (1 << i)), groups = set.flatMap((c) => c.group || [])
        if (new Set(groups).size < groups.length || (hot && set.some((c) => c.kind === 'boost'))) continue
        if (set.reduce((a, c) => a + c.minutes, 0) > m || set.reduce((a, c) => a + c.cost, 0) > b) continue
        const u = set.filter((c) => c.must).length, v = set.reduce((a, c) => a + c.value, 0)
        if (u > most || (u === most && v > best)) { most = u; best = v }
      }
      const s = selectActions(cs, { minutes: m, budget: b })
      expect(s.chosen.filter((c) => c.must).length).toBe(most); expect(s.value).toBeCloseTo(best, 6)
    }
  })
})

describe('what more time adds', () => {
  const r = rng(5), many = Array.from({ length: 12 }, (_, i) => ({ ...cand(`m${i}`, 10 + Math.floor(r() * 60), 5 + 5 * Math.floor(r() * 9)), ...(i < 3 ? { must: true } : {}) }))
  it('is the plan the slider gives, at every position', () => {
    for (let minutes = 10; minutes < 240; minutes += 5) {
      const lim = { minutes, budget: 0 }, now = selectActions(many, lim), more = moreTime(many, lim, now)
      if (!more) continue
      const next = selectActions(many, { minutes: minutes + more.extra, budget: 0 }).chosen.map((c) => c.id).sort()
      const said = [...now.chosen.filter((c) => !more.dropped.includes(c)), ...more.added].map((c) => c.id).sort()
      expect(said).toEqual(next)
    }
  })
  it('looks further when 30 minutes add nothing, and is silent when nothing is left', () => {
    const cs = [cand('a', 10, 10), cand('long', 50, 70)], lim = { minutes: 10, budget: 0 }
    expect(moreTime(cs, lim, selectActions(cs, lim))!.extra).toBe(60)
    const all = { minutes: 240, budget: 0 }
    expect(moreTime(cs, all, selectActions(cs, all))).toBe(null)
  })
  it('names the shortest time that holds what was asked for', () => {
    const few = many.slice(0, 7), lim = { minutes: 10, budget: 0 }, ids = few.slice(0, 4).map((c) => c.id), at = minutesFor(few, lim, ids)!
    const holds = (minutes: number) => { const got = selectActions(few, { minutes, budget: 0 }).chosen.map((c) => c.id); return ids.every((i) => got.includes(i)) }
    expect(holds(at)).toBe(true); expect(at > 10 && holds(at - 5)).toBe(false)
    expect(minutesFor([cand('huge', 10, 300)], lim, ['huge'])).toBe(null)
  })
})

describe('the plan of a workspace', () => {
  const me: Profile = { accountType: 'company', fullName: 'a', orgName: 'Nile Roast', role: '', handles: ['Nile Roast'], topics: [], setupDone: true, lang: 'en' }
  const bad = (o: Partial<Post> = {}) => post({ sentiment: 'negative', ...o })
  const posts = [...Array.from({ length: 12 }, (_, i) => bad({ reach: 1000 * i, ts: NOW - i * 36e5 })), bad({ urgent: true, reach: 5000, ts: NOW - 30 * 36e5 }), bad({ handled: true }), post({ sentiment: 'positive', reach: 9e4 }), bad({ lens: 'field' })]
  it('uses the extra time for the calmer complaints when many are urgent', () => {
    const many = [...Array.from({ length: 10 }, () => bad({ urgent: true, reach: 5000 })), ...Array.from({ length: 5 }, () => bad({ reach: 100 }))]
    const at = (minutes: number) => planDecision(me, many, [], { minutes, budget: 0 }, 40, NOW).waiting
    expect(at(60)).toEqual({ all: 15, planned: 12, offered: 15, urgent: 10, urgentPlanned: 10 }); expect(at(75).planned).toBe(15)
  })
  it('looks at twenty replies at most, the urgent one among them, and counts what waits', () => {
    const p = planDecision(me, [...posts, ...Array.from({ length: 12 }, () => bad())], [], { minutes: 25, budget: 100 }, 40, NOW)
    expect(p.waiting).toEqual({ all: 25, planned: 5, offered: 20, urgent: 1, urgentPlanned: 1 })
  })
  it('keeps the urgent rules when few complaints wait', () => {
    const p = planDecision(me, posts, [], { minutes: 25, budget: 100 }, 40, NOW)
    expect(p.waiting).toEqual({ all: 13, planned: 5, offered: 13, urgent: 1, urgentPlanned: 1 })
    expect(p.candidates.filter((c) => c.must).length).toBe(1); expect(p.selection.boostHeld).toBe(true)
  })
  it('says when the time does not cover every urgent mention', () => {
    const p = planDecision(me, Array.from({ length: 5 }, () => bad({ urgent: true })), [], { minutes: 10, budget: 0 }, 40, NOW)
    expect(p.waiting.urgent).toBe(5); expect(p.waiting.urgentPlanned).toBe(2)
  })
  it('counts complaints that waited more than a day, and only those', () => {
    expect(overdue(posts, NOW)).toEqual({ n: 1, reach: 5000 }); expect(overdue([], NOW)).toEqual({ n: 0, reach: 0 })
  })
  it('watches the busiest rival when that is the goal, even if you are talked about more', () => {
    const peers = [{ id: 'r', name: 'Rival A', links: {} }], all = [...posts, post({ lens: 'peer', peerId: 'r' })]
    const watch = (goal: Profile['goal']) => buildCandidates({ ...me, goal }, all, peers, [], NOW).filter((c) => c.kind === 'watch').length
    expect(watch('balanced')).toBe(0); expect(watch('rivals')).toBe(1)
  })
  it('gives "balanced" the values of a workspace with no goal, and other goals change them', () => {
    const f = [{ topic: 't', history: [], forecast: [], slope: 1, growth: 1.8, confidence: 0.6, rising: true }]
    const of = (goal?: Profile['goal']) => buildCandidates({ ...me, goal }, posts, [], f, NOW)
    expect(of('balanced')).toEqual(of(undefined)); expect(of('nonsense' as any)).toEqual(of(undefined)); expect(goalOf(null)).toBe('balanced')
    const v = (goal: Profile['goal'], kind: string) => of(goal).find((c) => c.kind === kind)!.value
    expect(v('growth', 'content')).toBeGreaterThan(v('balanced', 'content')); expect(v('reputation', 'reply')).toBeGreaterThan(v('balanced', 'reply'))
    for (const g of GOALS) expect(planDecision({ ...me, goal: g }, posts, [], { minutes: 5, budget: 500 }, 40, NOW).selection.chosen.every((c) => !!c.must)).toBe(true)
  })
})

describe('the time and budget kept on the device', () => {
  it('starts over when nothing usable was kept, and stays on the sliders', () => {
    for (const raw of [null, '', 'x', '[]', '7', '{"minutes":"90"}']) expect(readToday(raw)).toEqual(START)
    expect(readToday('{"minutes":9999,"budget":-5,"calls":20}')).toEqual({ minutes: 240, budget: 0, calls: 20 })
  })
})

describe('nothingFits', () => {
  it('is silent when something fits, and when there is nothing to plan', () => {
    expect(nothingFits([cand('a', 5, 10), cand('b', 9, 90)], { minutes: 30, budget: 0 })).toBe(null)
    expect(nothingFits([], { minutes: 30, budget: 0 })).toBe(null)
  })
  it('names the shortest action the budget already covers', () => {
    expect(nothingFits([cand('idea', 40, 45), cand('long', 60, 90), cand('ad', 30, 35, 80)], { minutes: 30, budget: 0 })).toEqual({ minutes: 45, budget: 0 })
  })
  it('names the money when that is what is missing', () => {
    expect(nothingFits([cand('ad', 30, 10, 50)], { minutes: 60, budget: 20 })).toEqual({ minutes: 10, budget: 50 })
  })
})

describe('allocateCollection', () => {
  const T = [{ id: 'a', label: 'A', weight: 5 }, { id: 'b', label: 'B', weight: 2 }, { id: 'c', label: 'C', weight: 1 }]
  it('spends exactly the budget and favours heavier targets', () => {
    const al = allocateCollection(T, 30)
    expect(al.reduce((s, x) => s + x.calls, 0)).toBe(30)
    expect(al[0].id).toBe('a'); expect(al.find((x) => x.id === 'a')!.calls).toBeGreaterThan(al.find((x) => x.id === 'c')!.calls)
  })
  it('gives every weighted target at least one call and skips zero weight', () => {
    const al = allocateCollection([...T, { id: 'z', label: 'Z', weight: 0 }], 10)
    expect(al.every((x) => x.calls >= 1)).toBe(true); expect(al.find((x) => x.id === 'z')).toBeUndefined()
  })
  it('is optimal against brute force on a small instance', () => {
    const budget = 8, f = (w: number, x: number) => w * (1 - Math.exp(-x / 4))
    let best = 0
    for (let a = 1; a <= budget; a++) for (let b = 1; a + b <= budget; b++) { const c = budget - a - b; if (c >= 1) best = Math.max(best, f(5, a) + f(2, b) + f(1, c)) }
    const al = Object.fromEntries(allocateCollection(T, budget).map((x) => [x.id, x.calls]))
    expect(f(5, al.a) + f(2, al.b) + f(1, al.c)).toBeCloseTo(best, 9)
  })
  it('handles an empty budget', () => { expect(allocateCollection(T, 0)).toEqual([]) })
})

describe('the plan a person started', () => {
  const morning = new Date(2026, 11, 30, 9).getTime(), next = new Date(2026, 11, 31, 9).getTime(), later = new Date(2027, 0, 1, 9).getTime()
  const one = post({ id: 'f1', sentiment: 'negative' }), two = post({ id: 'f2', sentiment: 'negative' })
  const chosen: Candidate[] = [
    { id: 'reply-f1', kind: 'reply', title: 'r1', why: '', value: 5, minutes: 5, cost: 0, group: 'f1' },
    { id: 'reply-f2', kind: 'reply', title: 'r2', why: '', value: 5, minutes: 5, cost: 0, group: 'f2' },
    { id: 'content-x', kind: 'content', title: 'c', why: '', value: 5, minutes: 45, cost: 0 },
  ]
  const plan = startPlan(chosen, morning)

  it('marks a reply done once its mention is handled', () => {
    expect(stillOpen(plan, [one, two]).map((i) => i.id)).toEqual(['reply-f1', 'reply-f2', 'content-x'])
    expect(stillOpen(plan, [{ ...one, handled: true }, two]).map((i) => i.id)).toEqual(['reply-f2', 'content-x'])
  })
  it('asks on the next visit only, and once', () => {
    expect(shouldAsk(plan, [one, two], morning)).toBe(false)
    expect(shouldAsk(plan, [one, two], next)).toBe(true)
    expect(shouldAsk({ ...plan, asked: dayOf(next) }, [one, two], later)).toBe(false)
    expect(shouldAsk({ ...plan, closed: true }, [one, two], next)).toBe(false)
    expect(shouldAsk({ ...plan, answered: plan.items.map((i) => i.id) }, [one, two], next)).toBe(false)
    expect(shouldAsk(null, [], next)).toBe(false)
  })
  it('starts over when what was kept is broken', () => {
    expect(readPlan('{"day":1}')).toBe(null)
    expect(readPlan('nonsense')).toBe(null)
    expect(readPlan(JSON.stringify(plan))).toEqual(plan)
  })
  it('values a kind less after it was answered "not relevant", and nothing else', () => {
    const posts = [post({ sentiment: 'negative', reach: 1000 }), post({ sentiment: 'positive', reach: 1000 })]
    const of = (lessOf?: Profile['lessOf']) => buildCandidates({ lessOf } as Profile, posts, [], [], NOW)
    const value = (list: Candidate[], kind: string) => list.find((c) => c.kind === kind)!.value
    expect(value(of(['amplify']), 'amplify')).toBeCloseTo(value(of(), 'amplify') * 0.6, 0)
    expect(value(of(['amplify']), 'reply')).toBe(value(of(), 'reply'))
  })
})
