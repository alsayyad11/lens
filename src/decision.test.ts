import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { allocateCollection, forecastTopics, linearFit, nothingFits, priorityScore, rankMentions, selectActions, type Candidate } from './decision'
import type { Post } from './types'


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
