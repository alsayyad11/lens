import { describe, it } from 'node:test'
import assert from 'node:assert/strict'
import { baseline, computeChanges, dedupe, matchRule, matchTerm, sourceHealth, surprise, topicStatus, capNote } from './changes'
import type { Post, Profile } from './types'

const H = 3600000, D = 24 * H, NOW = Date.UTC(2026, 11, 24, 12)
const mk = (i: number, ago: number, o: Partial<Post> = {}): Post => ({ id: 'p' + i, lens: 'name', author: 'a' + i, source: 'News', text: 'text ' + i, sentiment: 'neutral', reach: 1, reactions: 0, ts: NOW - ago, ...o })
describe('changes', () => {
  it('baseline compares the same window, not a partial day with a full one', () => {
    const ps: Post[] = []
    for (let d = 0; d < 8; d++) for (let k = 0; k < 4; k++) ps.push(mk(d * 10 + k, d * D + k * H))
    const b = baseline(ps, () => true, NOW)
    assert.equal(b.now, 4); assert.equal(b.base, 4); assert.ok(Math.abs(surprise(b.now, b.base!)) < 1)
  })
  it('no baseline until three earlier days hold data', () => {
    assert.equal(baseline([mk(1, H), mk(2, D + H)], () => true, NOW).base, null)
  })
  it('dedupe folds copies and keeps page changes apart', () => {
    const r = dedupe([mk(1, H, { text: 'Same text https://x.co/1' }), mk(2, 2 * H, { text: 'same   text' }), mk(3, H, { text: 'other' })])
    assert.equal(r.items.length, 2); assert.equal(r.folded, 1)
  })
  it('short terms match whole words only', () => {
    assert.equal(matchTerm('company policy update', 'PO'), false); assert.equal(matchTerm('the PO approved it', 'po'), true)
    assert.equal(matchRule('growth hacking tips', 'growth -hacking'), false); assert.equal(matchRule('growth plan', 'growth -hacking'), true)
  })
  it('topic status explains zero', () => {
    assert.equal(topicStatus('x', [], 7, false, NOW).state, 'empty_workspace')
    assert.equal(topicStatus('zzz', [mk(1, H)], 7, false, NOW).state, 'quiet')
    assert.equal(topicStatus('zzz', [mk(1, H)], 7, true, NOW).state, 'sources_stale')
    assert.equal(topicStatus('text', [mk(1, H)], 7, false, NOW).state, 'active')
  })
  it('source health separates quiet from stopped', () => {
    assert.equal(sourceHealth(undefined, NOW), 'never')
    assert.equal(sourceHealth({ state: 'ok', last: NOW - H, count: 0 }, NOW), 'quiet')
    assert.equal(sourceHealth({ state: 'ok', last: NOW - 5 * H, count: 3 }, NOW), 'stopped')
    assert.equal(sourceHealth({ state: 'ok', last: NOW - H, count: 3 }, NOW), 'ok')
    assert.equal(sourceHealth({ state: 'failed', last: NOW }, NOW), 'failed')
  })
  it('ranks by surprise and skips page changes', () => {
    const ps: Post[] = []
    let n = 0
    for (let d = 1; d <= 7; d++) for (let k = 0; k < 2; k++) ps.push(mk(n++, d * D + k * H, { sentiment: 'negative' }))
    for (let k = 0; k < 9; k++) ps.push(mk(n++, k * H + 1, { sentiment: 'negative' }))
    for (let k = 0; k < 9; k++) ps.push(mk(n++, k * H + 2, { sentiment: 'negative', kind: 'page_change' }))
    const prof = { topics: [] } as unknown as Profile
    const r = computeChanges(ps, prof, [], false, NOW)
    assert.equal(r.items[0].id, 'neg'); assert.equal(r.items[0].now, 9); assert.ok(r.items[0].why.includes('usual 2'))
  })
  it('cap note only when capped', () => { assert.equal(capNote(10, 10, false), ''); assert.equal(capNote(150, 175, false), 'Showing 150 of 175') })
})

import { peerRows } from './changes'
describe('peerRows', () => {
  it('levels are relative to the peer itself', () => {
    const ps: Post[] = []; let n = 0
    for (let d = 1; d <= 7; d++) ps.push(mk(n++, d * D + H, { lens: 'peer', peerId: 'a' }))
    for (let k = 0; k < 4; k++) ps.push(mk(n++, k * H + 5, { lens: 'peer', peerId: 'a', text: 'burst ' + k }))
    ps.push(mk(n++, 3 * D, { lens: 'peer', peerId: 'b' }))
    const r = peerRows(ps, [{ id: 'a', name: 'A' }, { id: 'b', name: 'B' }, { id: 'c', name: 'C' }], NOW)
    assert.equal(r[0].level, 'hot'); assert.equal(r[0].today, 4); assert.equal(r[0].change, 300)
    assert.equal(r[1].level, 'light'); assert.equal(r[2].level, 'new')
  })
})
